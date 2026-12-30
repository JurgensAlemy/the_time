import Dexie from 'dexie';
import { db } from './database';
import { estimateValueBytes } from './storageService';

const EXPECTED = [
  'events',
  'notes',
  'wishes',
  'schedules',
  'cycles',
  'reminders',
  'settings',
  'moments',
  'specialDates',
  'letters',
  'courses',
  'academicTasks',
  'notifications',
  'recurringEvents',
  'recurrenceExceptions'
];

const SHARED_TABLES = [
  'sharedMoments',
  'sharedOperations',
  'sharedCouples',
  'sharedPlans',
  'sharedLetters',
  'sharedNotificationInbox',
  'sharedNotificationScopes'
];

function getPersonalBackupTables() {
  const names = new Set(
    db.tables.map(table => table.name)
  );

  const expectedSchema = db.verno === 13
    ? [...EXPECTED, ...SHARED_TABLES]
    : null;

  check(
    db.name === 'TheTimeDB' &&
    expectedSchema !== null &&
    names.size === expectedSchema.length &&
    expectedSchema.every(name => names.has(name)),
    'El esquema cambió. Revisa las tablas antes de exportar.'
  );

  return EXPECTED.map(name => db.table(name));
}

function isAccountSetting(tableName, record) {
  return (
    tableName === 'settings' &&
    typeof record?.key === 'string' &&
    record.key.startsWith('profileLink:')
  );
}

// Solo inventario. Nunca devuelve contenido personal ni modifica los registros.
export async function getBackupPreview() {
  const tables = getPersonalBackupTables();

  const result = {
    database: db.name, version: db.verno, tables: [],
    records: 0, estimatedBytes: 0, profile: false,
    archivedEvents: 0, archivedCycles: 0,
    photos: { blobs: 0, files: 0, bytes: 0, absent: 0, other: 0, empty: 0 },
    binaryValues: 0, review: []
  };

  // Misma transacción para que los totales correspondan al mismo instante.
  await db.transaction('r', tables, async () => {
    for (const table of tables) {
      const row = { name: table.name, count: 0, bytes: 0, binary: 0 };
      await table.each(record => {
        if (isAccountSetting(table.name, record)) return;

        row.count++;
        row.bytes += estimateValueBytes(record);
        const seen = new WeakSet();
        function inspect(value) {
          if (!value || typeof value !== 'object' || seen.has(value)) return;
          seen.add(value);
          if (value instanceof Blob || value instanceof ArrayBuffer ||
            ArrayBuffer.isView(value)) {
            row.binary++;
          } else if (value instanceof Map || value instanceof Set) {
            value.forEach((item, key) => { inspect(key); inspect(item); });
          } else {
            Object.values(value).forEach(inspect);
          }
        }
        inspect(record);
        if (table.name === 'settings' && record.key === 'profile') {
          result.profile = true;
        }
        if (table.name === 'events' && record.archivedAt) result.archivedEvents++;
        if (table.name === 'cycles' && record.archivedAt) result.archivedCycles++;
        if (table.name !== 'moments') return;
        const photo = record.photo;
        const stats = result.photos;
        if (photo == null) stats.absent++;
        else if (photo instanceof Blob) {
          if (typeof File !== 'undefined' && photo instanceof File) stats.files++;
          else stats.blobs++;
          stats.bytes += photo.size;
          if (!photo.size) stats.empty++;
        } else stats.other++;
      });
      result.records += row.count;
      result.estimatedBytes += row.bytes;
      result.binaryValues += row.binary;
      result.tables.push(row);
    }
  });
  if (result.photos.empty) result.review.push('Hay fotos de cero bytes.');
  if (result.photos.other) result.review.push('Hay fotos de otro formato.');
  if (!result.photos.files && !result.photos.blobs) {
    result.review.push('No hay fotos binarias para comprobar en este origen.');
  }
  if (!result.profile) result.review.push('No se encontró la clave profile.');

  return result;
}

// Formato 1: firma, SHA-256 del resto, longitud de metadatos (uint32 BE),
// JSON UTF-8 y bloques binarios consecutivos sin recomprimir.
const enc = new TextEncoder();
const magic = enc.encode('THETIME1');
const limit = 64 * 1024 * 1024;
function check(ok, message = 'Estructura del respaldo no válida.') {
  if (!ok) throw new Error(message);
}
function equal(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
async function digest(bytes) {
  check(globalThis.crypto?.subtle, 'Abre la página en localhost para verificar el archivo.');
  return new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
}
function pack(value, blocks, stack = new Set()) {
  if (value === undefined) return ['undefined'];
  if (typeof value === 'number') {
    check(Number.isFinite(value), 'Número no compatible.');
    return Object.is(value, -0) ? ['minusZero'] : value;
  }
  if (value === null || ['string', 'boolean'].includes(typeof value)) return value;
  if (value instanceof Date) return ['date', value.toISOString()];
  if (value instanceof Blob) {
    blocks.push(value);
    return typeof File !== 'undefined' && value instanceof File
      ? ['file', value.size, value.type, value.name, value.lastModified]
      : ['blob', value.size, value.type];
  }
  check(!stack.has(value) && stack.size < 70, 'Referencia circular o estructura demasiado profunda.');
  stack.add(value);
  let result;
  if (Array.isArray(value)) {
    check((Object.keys(value).length === value.length && Array.from(value.keys()).every(i => Object.hasOwn(value, i))),
      'Lista incompleta.');
    result = ['list', value.map(v => pack(v, blocks, stack))];
  } else {
    check(typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype,
      'Hay un tipo de dato no compatible. Se detuvo la exportación.');
    result = ['object', Object.entries(value).map(([k, v]) => [k, pack(v, blocks, stack)])];
  }
  stack.delete(value);
  return result;
}

function unpack(node, cursor, depth = 0) {
  check(depth <= 70);
  if (!Array.isArray(node)) {
    check(node === null || typeof node === 'boolean' || typeof node === 'string' || Number.isFinite(node));
    return node;
  }
  const [tag, value, type, name, modified] = node;
  if (tag === 'undefined' || tag === 'minusZero') {
    check(node.length === 1);
    return tag === 'undefined' ? undefined : -0;
  }
  if (tag === 'blob' || tag === 'file') {
    check(Number.isSafeInteger(value) && value >= 0 && cursor.pos + value <= cursor.file.size);
    check(typeof type === 'string' && node.length === (tag === 'file' ? 5 : 3));
    const part = cursor.file.slice(cursor.pos, cursor.pos + value, type);
    cursor.pos += value;
    if (tag === 'blob') return part;
    check(typeof name === 'string' && Number.isSafeInteger(modified));
    return new File([part], name, { type, lastModified: modified });
  }
  check(node.length === 2);
  if (tag === 'date') {
    check(typeof value === 'string' && Number.isFinite(Date.parse(value)));
    return new Date(value);
  }
  check(Array.isArray(value));
  if (tag === 'list') return value.map(v => unpack(v, cursor, depth + 1));
  check(tag === 'object');
  const keys = new Set();
  return Object.fromEntries(value.map(pair => {
    check(Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string' && !keys.has(pair[0]));
    check(!['__proto__', 'prototype', 'constructor'].includes(pair[0]));
    keys.add(pair[0]);
    return [pair[0], unpack(pair[1], cursor, depth + 1)];
  }));
}

export async function verifyBackup(file) {
  return (await parseBackup(file)).summary;
}

async function parseBackup(file) {
  const rows = new Map();
  check(file instanceof Blob && file.size > 44 && file.size <= limit, 'Archivo vacío, incompleto o mayor de 64 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  check(equal(bytes.subarray(0, 8), magic), 'Formato desconocido. Selecciona un archivo .thetime del paso 2.');
  const hash = await digest(bytes.subarray(40));
  check(equal(bytes.subarray(8, 40), hash), 'La copia está dañada o incompleta.');
  const end = 44 + new DataView(bytes.buffer).getUint32(40);
  check(end <= bytes.length);
  const meta = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(44, end)));
  check(meta?.database === 'TheTimeDB' && meta.version === 9 && meta.format === 1 &&
    typeof meta.createdAt === 'string' && Number.isFinite(Date.parse(meta.createdAt)), 'Versión incompatible.');
  check(Array.isArray(meta.tables) && meta.tables.length === EXPECTED.length);
  const cursor = { file, pos: end };
  const summary = {
    records: 0, photos: 0, photoBytes: 0, archivedEvents: 0, archivedCycles: 0, profile: false,
    tables: [], createdAt: meta.createdAt, size: file.size, fingerprint: Array.from(hash, v => v.toString(16).padStart(2, '0')).join('')
  };
  for (const [index, table] of meta.tables.entries()) {
    check(table?.name === EXPECTED[index] && Array.isArray(table.rows));
    const keys = new Set();
    rows.set(table.name, []);
    for (const item of table.rows) {
      const row = unpack(item, cursor);
      check(row && Object.getPrototypeOf(row) === Object.prototype);
      const setting = table.name === 'settings';
      const key = setting ? row.key : row.id;
      check((setting ? typeof key === 'string' : Number.isSafeInteger(key)) && !keys.has(key),
        'Clave ausente o duplicada en ' + table.name);
      keys.add(key);
      rows.get(table.name).push(row);
      if (setting && key === 'profile') summary.profile = true;
      if (table.name === 'events' && row.archivedAt) summary.archivedEvents++;
      if (table.name === 'cycles' && row.archivedAt) summary.archivedCycles++;
      if (table.name === 'moments' && row.photo != null) {
        check(row.photo instanceof Blob && row.photo.size > 0, 'Foto vacía o incompatible en momentos.');
        summary.photos++;
        summary.photoBytes += row.photo.size;
      }
    }
    summary.records += keys.size;
    summary.tables.push({ name: table.name, count: keys.size });
  }
  check(cursor.pos === file.size, 'El tamaño de los adjuntos no coincide.');
  return { summary, rows };
}

export async function createBackup() {
  getPersonalBackupTables();

  return serialize(
    db,
    new Date().toISOString()
  );
}

async function serialize(
  source,
  createdAt,
  { includeAccountSettings = false } = {}
) {
  const tables = EXPECTED.map(name => source.table(name));
  const blocks = [];
  const meta = {
    format: 1,
    database: db.name,
    version: 9,
    createdAt,
    tables: []
  };
  let estimated = 0;
  await source.transaction('r', tables, async () => {
    for (const table of tables) {
      const rows = [];
      await table.each(record => {
        if (
          !includeAccountSettings &&
          isAccountSetting(table.name, record)
        ) return;

        estimated += estimateValueBytes(record);
        check(estimated <= limit, 'Esta prueba admite hasta 64 MiB.');
        rows.push(pack(record, blocks));
      });
      meta.tables.push({ name: table.name, rows });
    }
  });
  const json = enc.encode(JSON.stringify(meta));
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, json.length);
  const content = new Blob([length.buffer, json, ...blocks]);
  check(content.size + 40 <= limit, 'Esta prueba admite hasta 64 MiB.');
  const hash = await digest(await content.arrayBuffer());
  const file = new Blob([magic, hash, content], { type: 'application/octet-stream' });
  const summary = await verifyBackup(file);
  const filename = 'TheTime-' + meta.createdAt.replace(/[:.]/g, '-') + '.thetime';
  return { file, filename, summary };
}

// El destino siempre se crea aquí. Ni la página ni el archivo eligen su nombre.
export async function testRestore(file) {
  const { summary, rows } = await parseBackup(file);
  getPersonalBackupTables();
  const schema = Object.fromEntries(EXPECTED.map(name => {
    const { primKey, indexes } = db.table(name).schema;
    return [name, [primKey, ...indexes].map(index => index.src).join(', ')];
  }));
  const name = 'TheTime_Prueba_' + crypto.randomUUID();
  const temp = new Dexie(name);
  temp.version(9).stores(schema);
  try {
    await temp.open();
    await temp.transaction('rw', temp.tables, async () => {
      for (const [table, records] of rows) {
        if (records.length) await temp.table(table).bulkAdd(records);
      }
    });
    // Leer tras cerrar y abrir, conservando la fecha original para comparar
    // cada campo serializado y todos los adjuntos con el archivo de entrada.
    temp.close();
    await temp.open();
    const copy = await serialize(temp, summary.createdAt, {
      includeAccountSettings: true
    });
    check(copy.summary.fingerprint === summary.fingerprint,
      'La lectura posterior difiere del respaldo. No se modificó TheTimeDB.');
    return summary;
  } catch (error) {
    if (error.name === 'Error') throw error;
    throw new Error('Falló la prueba temporal (' + error.name + '). TheTimeDB sigue intacta.');
  } finally {
    temp.close();
    try {
      await Dexie.delete(name);
    } catch {
      throw new Error('No se pudo eliminar la base temporal ' + name + '. TheTimeDB sigue intacta.');
    }
  }
}

// Comparar dentro de la misma transacción que realiza el reemplazo.
// Dexie.waitFor mantiene abierta la transacción durante la lectura de los Blob.
async function compareRows(expected, message) {
  for (const [name, rows] of expected) {
    const actual = (await db.table(name).toArray())
      .filter(record => !isAccountSetting(name, record));
    check(actual.length === rows.length, message);
    for (let i = 0; i < rows.length; i++) {
      const a = [], b = [];
      check(JSON.stringify(pack(actual[i], a)) === JSON.stringify(pack(rows[i], b)), message);
      for (let j = 0; j < a.length; j++) {
        const [left, right] = await Dexie.waitFor(Promise.all([a[j].arrayBuffer(), b[j].arrayBuffer()]));
        check(equal(new Uint8Array(left), new Uint8Array(right)), message);
      }
    }
  }
}

// Los avisos se gestionan por separado después de confirmar la transacción.
export async function prepareRestore(file) {
  check(['localhost', '127.0.0.1'].includes(location.hostname), 'Utiliza The Time en el dispositivo o en localhost.');
  const input = new Blob([await checkedBytes(file)]);
  const incoming = await testRestore(input);
  const prior = await createBackup();
  const { rows: target } = await parseBackup(input);

  target.set(
    'settings',
    target.get('settings').filter(
      record => !isAccountSetting('settings', record)
    )
  );

  const { rows: before } = await parseBackup(prior.file);

  let identical = false;

  await db.transaction('r', getPersonalBackupTables(), async () => {
    try {
      await compareRows(
        target,
        'Los respaldos son diferentes.'
      );

      identical = true;
    } catch (error) {
      if (error.message !== 'Los respaldos son diferentes.') {
        throw error;
      }
    }
  });

  let used = false;
  async function validatePrior(saved) {
    const verified = await verifyBackup(saved);
    check(verified.fingerprint === prior.summary.fingerprint,
      'Selecciona la copia previa que acabas de descargar en esta sesión.');
  }
  async function commit(saved, confirmation) {
    check(!used && !identical && confirmation === 'RESTAURAR', 'Operación no confirmada o ya realizada.');
    used = true;
    await validatePrior(saved);
    await db.transaction('rw', getPersonalBackupTables(), async () => {
      await compareRows(before, 'Los datos cambiaron. Vuelve a preparar la restauración.');

      const accountSettings = await db.settings
        .where('key')
        .startsWith('profileLink:')
        .toArray();

      const hasLinkedProfile = accountSettings.some(
        setting => setting.value?.enabled === true
      );

      if (hasLinkedProfile) {
        const currentProfile = await db.settings.get('profile');

        const restoredProfile = target.get('settings').find(
          setting => setting.key === 'profile'
        );

        check(
          currentProfile &&
          restoredProfile &&
          currentProfile.value?.name === restoredProfile.value?.name &&
          currentProfile.value?.favoriteColor === restoredProfile.value?.favoriteColor,
          'El respaldo contiene una identidad diferente. Desvincula tus perfiles antes de restaurarlo.'
        );
      }

      for (const [name, rows] of target) {
        const table = db.table(name);

        if (name === 'settings') {
          const currentSettings = await table.toArray();

          const keysToDelete = currentSettings
            .filter(record => !isAccountSetting(name, record))
            .map(record => record.key);

          if (keysToDelete.length) {
            await table.bulkDelete(keysToDelete);
          }
        } else {
          await table.clear();
        }

        if (rows.length) {
          await table.bulkAdd(rows);
        }
      }
      await compareRows(target, 'La comprobación falló. Se canceló la transacción.');
    });
    return incoming;
  }
  return { incoming, prior, identical, validatePrior, commit };
}

async function checkedBytes(file) {
  check(file instanceof Blob && file.size > 44 && file.size <= limit, 'Selecciona una copia de hasta 64 MiB.');
  return file.arrayBuffer();
}

import { registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { db } from './database';

const files = registerPlugin('BackupFiles');
const block = 96 * 1024;
const max = 64 * 1024 * 1024 + 53;

export async function saveAndroidCopy(file,name) {
  if (file.size > max || await file.slice(0,8).text() !== 'THETIME2') throw new Error('Se requiere una copia cifrada válida.');
  if ((await files.choose({name})).cancelled) return false;
  try {
    for (let start = 0; start < file.size; start += block) {
      const bytes = new Uint8Array(await file.slice(start,start+block).arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i,i+8192));
      }
      await files.writePart({data:btoa(binary)});
    }
  } finally { await files.finishFile(); }
  return true;
}

export async function pickAndroidCopy() {
  if ((await files.choose({})).cancelled) return null;
  const parts = [];
  let size = 0;
  try {
    while (true) {
      const {data} = await files.readPart();
      if (data === '') break;
      const binary = atob(data);
      size += binary.length;
      if (!binary.length || size > max) throw new Error('Tamaño no válido.');
      parts.push(Uint8Array.from(binary, c=>c.charCodeAt(0)));
    }
  } finally { await files.finishFile(); }
  return new Blob(parts);
}

// El registro v9 conserva la próxima fecha de aviso, no todas las reglas de Android.
// Las sincronizaciones habituales de App.jsx se vuelven a ejecutar tras la recarga.
export async function reconcileAlarms(retry = false) {
  const api = LocalNotifications;
  const rows = await db.notifications.where('status').equals('scheduled').toArray();
  const future = rows.filter(r=>Date.parse(r.scheduledAt)>Date.now());
  const pending = (await api.getPending()).notifications;
  if (!retry && pending.length) await api.cancel({notifications:pending.map(({id})=>({id}))});
  // Quitar solo avisos de The Time anteriores a la restauración, no su historial en Dexie.
  let warning = false;
  try { if (!retry) await api.removeAllDeliveredNotifications(); } catch { warning = true; }
  if (future.length && (await api.checkPermissions()).display !== 'granted') {
    return 'Activa las notificaciones de The Time y vuelve a sincronizar los avisos.';
  }
  const present = new Set(pending.map(n=>n.id));
  for (const row of future) {
    if (retry && present.has(row.nativeId)) continue;
    if (!Number.isInteger(row.nativeId) || row.nativeId < -2147483648 || row.nativeId > 2147483647) {
      warning = true; continue;
    }
    try {
      await api.schedule({notifications:[{
        id:row.nativeId, title:row.title || 'The Time', body:row.body || '',
        extra:row.extra || {}, schedule:{at:new Date(row.scheduledAt)}
      }]});
    } catch { warning = true; }
  }
  const ids = new Set((await api.getPending()).notifications.map(n=>n.id));
  const count = future.filter(r=>ids.has(r.nativeId)).length;
  return 'Avisos futuros registrados en Android · ' + count + ' de ' + future.length +
    (warning || count !== future.length ? '. Revisa los recordatorios.' : '');
}

import { db } from './database';

const encoder = new TextEncoder();

export function estimateValueBytes(value, seen = new WeakSet()) {
  if (value === null || value === undefined) return 0;

  if (typeof value === 'string') {
    return encoder.encode(value).byteLength;
  }

  if (typeof value === 'number') return 8;
  if (typeof value === 'boolean') return 1;

  if (value instanceof Blob) return value.size;
  if (value instanceof Date) return 8;

  if (value instanceof ArrayBuffer) {
    return value.byteLength;
  }

  if (ArrayBuffer.isView(value)) {
    return value.byteLength;
  }

  if (typeof value === 'object') {
    if (seen.has(value)) return 0;
    seen.add(value);

    let bytes = 0;

    for (const [key, item] of Object.entries(value)) {
      bytes += encoder.encode(key).byteLength;
      bytes += estimateValueBytes(item, seen);
    }

    return bytes;
  }

  return 0;
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];

  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );

  const value = bytes / Math.pow(1024, index);

  return `${value.toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

export async function getTableStorage(tableName) {
  const table = db.table(tableName);

  let bytes = 0;
  let count = 0;

  await table.each(record => {
    bytes += estimateValueBytes(record);
    count++;
  });

  return {
    table: tableName,
    count,
    bytes
  };
}

export async function getStorageOverview() {
  const tables = [];

  for (const table of db.tables) {
    tables.push(await getTableStorage(table.name));
  }

  const totalBytes = tables.reduce(
    (total, table) => total + table.bytes,
    0
  );

  const totalRecords = tables.reduce(
    (total, table) => total + table.count,
    0
  );

  let browserStorage = null;

  if (navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate();

      browserStorage = {
        usage: estimate.usage ?? null,
        quota: estimate.quota ?? null
      };
    } catch {
      browserStorage = null;
    }
  }

  return {
    totalBytes,
    totalRecords,
    tables,
    browserStorage,
    calculatedAt: new Date().toISOString()
  };
}
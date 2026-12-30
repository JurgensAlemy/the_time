// THETIME2 | salt (16) | IV (12) | AES-GCM(tema + THETIME1) | tag (16).
// El encabezado completo se autentica como datos adicionales.
const encoder = new TextEncoder();
const magic = encoder.encode('THETIME2');
const max = 64 * 1024 * 1024;
const themes = [null, 'light', 'dark'];

async function derive(password, header) {
  if (!globalThis.crypto?.subtle) throw new Error('Abre The Time en localhost o HTTPS.');
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: header.slice(8,24)
  }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt','decrypt']);
}
function params(header) {
  return {name:'AES-GCM', iv:header.slice(24), additionalData:header, tagLength:128};
}
export async function protect(file, password, theme) {
  if (password.trim().length < 12) throw new Error('Usa al menos 12 caracteres.');
  if (file.size > max) throw new Error('La copia supera los 64 MiB.');
  const header = crypto.getRandomValues(new Uint8Array(36));
  header.set(magic);
  const key = await derive(password, header);
  const raw = await new Blob([Uint8Array.of(Math.max(0,themes.indexOf(theme))),file]).arrayBuffer();
  const cipher = await crypto.subtle.encrypt(params(header), key, raw);
  return new Blob([header,cipher], {type:'application/octet-stream'});
}
export async function readCopy(file, password) {
  if (!file || file.size < 45 || file.size > max + 53) throw new Error('Tamaño de archivo no válido.');
  const header = new Uint8Array(await file.slice(0,36).arrayBuffer());
  const name = new TextDecoder().decode(header.slice(0,8));
  if (name === 'THETIME1') return {file, theme:null, encrypted:false};
  if (name !== 'THETIME2') throw new Error('Formato de copia desconocido.');
  if (!password) throw new Error('Ingresa la contraseña de la copia.');
  const key = await derive(password,header);
  try {
    const data = await crypto.subtle.decrypt(params(header), key, await file.slice(36).arrayBuffer());
    const id = new Uint8Array(data)[0];
    if (id >= themes.length) throw new Error();
    return {file:new Blob([new Uint8Array(data,1)]), theme:themes[id], encrypted:true};
  } catch {
    throw new Error('Contraseña incorrecta o archivo dañado.');
  }
}
export async function checkDownload(file, expected) {
  if (!file || file.size !== expected.size) throw new Error('Selecciona la descarga de esta sesión.');
  const [a,b] = await Promise.all([file,expected].map(async f =>
    new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))));
  if (!a.every((v,i)=>v===b[i])) throw new Error('El archivo no coincide con la descarga preparada.');
}

import {createBackup,verifyBackup} from './backupService';
import {protect,readCopy,checkDownload} from './protectedBackup';
import {saveAndroidCopy,pickAndroidCopy} from './androidBackup';

export async function prepareJKBackup(secret,repeat,theme) {
    if(typeof secret!=='string'||secret.trim().length<12)throw new Error('Usa una contraseña de al menos 12 caracteres.');
    if(secret!==repeat)throw new Error('Las contraseñas no coinciden.');
    const raw=await createBackup();
    const file=await protect(raw.file,secret,theme==='light'?'light':'dark');
    const opened=await readCopy(file,secret);
    const verified=await verifyBackup(opened.file);
    if(!opened.encrypted||verified.fingerprint!==raw.summary.fingerprint)throw new Error('No pude verificar la copia cifrada.');
    return {file,name:raw.filename,info:verified};
}

export async function saveJKBackup(copy) {
    return saveAndroidCopy(copy.file,copy.name);
}

export async function verifyJKBackupFile(copy,selected) {
    // The original encrypted bytes were decrypted and validated before export.
    // An exact byte check after reading from storage verifies the same authenticated file.
    if(!selected)return false;
    await checkDownload(selected,copy.file);
    return true;
}

export async function verifyAndroidJKBackup(copy) {
    const selected=await pickAndroidCopy();
    return verifyJKBackupFile(copy,selected);
}

export function markJKBackupVerified(copy) {
    // Same verification stamp as BackupManager, only after the file is checked.
    try {localStorage.setItem('thetime-last-verified',copy.info.createdAt);return true;}
    catch{return false;}
}

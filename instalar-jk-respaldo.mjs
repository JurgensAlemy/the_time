// Integración mínima con el bloqueo de navegación que ya usa The Time.
import fs from 'node:fs';
import path from 'node:path';
const file='src/App.jsx';
try {
    const src=fs.readFileSync(file,'utf8');
    const tag=/<JKAssistant\s+onNavigate=\{handleJKNavigate\}\s+onSaveProfile=\{handleProfileSave\}(?:\s+onNavigationLock=\{setNavigationLocked\})?\s*\/>/g;
    const found=src.match(tag)||[];
    if(found.length!==1||!src.includes('setNavigationLocked'))throw new Error('No encuentro la integración previa de JK Control. No se modificó App.jsx.');
    if(found[0].includes('onNavigationLock='))console.log('JK Respaldo ya está integrado.');
    else{
        const folder=path.join('.jk-backups','respaldo-'+new Date().toISOString().replace(/[:.]/g,'-'),'src');
        fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(folder,'App.jsx'),src,{flag:'wx'});
        const updated=src.replace(tag,'<JKAssistant onNavigate={handleJKNavigate} onSaveProfile={handleProfileSave} onNavigationLock={setNavigationLocked} />');
        try{fs.writeFileSync(file,updated,'utf8');}catch(e){fs.writeFileSync(file,src,'utf8');throw e;}
        console.log('Respaldo de App.jsx:',folder);
        console.log('JK Respaldo integrado correctamente. Ejecuta npm run build.');
    }
}catch(e){console.error(e.message);process.exitCode=1;}

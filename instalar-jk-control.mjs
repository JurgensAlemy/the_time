// Integrates only three points in existing application files; aborts if anchors changed.
// Run once from TheTime root: node instalar-jk-control.mjs
import fs from 'node:fs';
import path from 'node:path';

const edits=[];
function prepare(file,marker,edit){
    const original=fs.readFileSync(file,'utf8');
    if(original.includes(marker)){console.log('Ya integrado:',file);return;}
    const next=edit(original);
    if(next===original||!next.includes(marker))throw new Error('No encontré el punto de integración en '+file+'. No se modificarán los archivos de la aplicación.');
    edits.push({file,original,next});
}
function once(source,needle,insertion,file) {
    const first=source.indexOf(needle);
    if(first<0||source.indexOf(needle,first+needle.length)>=0)throw new Error('El punto de integración no es único en '+file);
    return source.replace(needle,insertion);
}

try {
    prepare('src/App.jsx','function handleJKNavigate(target)',s=>{
        const anchor='function navigateTo(targetPage) {';
        const helper=`function handleJKNavigate(target) {
    if (navigationLocked || !target || !['home','calendar','notes','university','dalia','statistics','notifications','dailySummary','settings'].includes(target.page)) return false;
    if (target.page === 'university' && !profile?.studiesEnabled) return false;
    if (target.page === 'dalia' && (!profile?.hasSpecialPerson || !profile?.specialSectionEnabled)) return false;
    if (target.page === 'settings' && target.section) {
      if (!['account','backup','storage','personal','appearance','studies','special'].includes(target.section)) return false;
      setSearchTarget({ type: 'jkSettingsSection', page: 'settings', section: target.section });
    } else if (target.page === 'dalia' && target.mode) {
      if (!['personal','shared'].includes(target.mode)) return false;
      if (target.space && !['moments','wishes','dates','letters'].includes(target.space)) return false;
      setSearchTarget({ type: 'jkSpecialNavigation', page: 'dalia', mode: target.mode, space: target.space || null });
    } else {
      setSearchTarget(null);
    }
    navigateTo(target.page);
    return true;
  }

  `;
        const candidates=s.match(/<JKAssistant\s*\/>/g)||[];
        if(candidates.length!==1||!s.includes('function handleProfileSave(')||!s.includes('setSearchTarget('))throw new Error('App.jsx no coincide con la versión esperada.');
        s=once(s,anchor,helper+anchor,'App.jsx');
        return s.replace(candidates[0],'<JKAssistant onNavigate={handleJKNavigate} onSaveProfile={handleProfileSave} />');
    });
    prepare('src/components/ProfileSettings.jsx',"searchTarget?.type !== 'jkSettingsSection'",s=>{
        const anchor='const settingsGroups = [';
        const effect=`useEffect(() => {
    if (searchTarget?.type !== 'jkSettingsSection' || searchTarget?.page !== 'settings' || saving) return;
    const section=searchTarget.section;
    if (!['account','backup','storage','personal','appearance','studies','special'].includes(section)) return;
    setActiveSection(section);
    setError('');
    onSearchHandled?.();
  }, [searchTarget, onSearchHandled, saving]);

  `;
        if(!s.includes("setActiveSection(")||!s.includes('onSearchHandled'))throw new Error('ProfileSettings.jsx no coincide.');
        return once(s,anchor,effect+anchor,'ProfileSettings.jsx');
    });
    prepare('src/components/SpecialPerson.jsx',"searchTarget.type === 'jkSpecialNavigation'",s=>{
        const anchor='if (!searchTarget) return;';
        const branch=`
        if (searchTarget.type === 'jkSpecialNavigation' && searchTarget.page === 'dalia') {
            const mode=searchTarget.mode === 'shared' ? 'shared' : 'personal';
            const space=mode === 'personal' && ['moments','wishes','dates','letters'].includes(searchTarget.space) ? searchTarget.space : null;
            setChildSearchTarget(null);
            setActiveSpace(space);
            setSpaceMode(mode);
            onSearchHandled?.();
            return;
        }`;
        if(!s.includes("setSpaceMode(")||!s.includes('setChildSearchTarget('))throw new Error('SpecialPerson.jsx no coincide.');
        return once(s,anchor,anchor+'\n'+branch,'SpecialPerson.jsx');
    });
    if(edits.length){
        const root=path.join('.jk-backups','control-'+new Date().toISOString().replace(/[:.]/g,'-'));
        for(const e of edits){
            const out=path.join(root,e.file);
            fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,e.original,{flag:'wx'});
        }
        const written=[];
        try {
            for(const e of edits){written.push(e);fs.writeFileSync(e.file,e.next,'utf8');}
        } catch(error) {
            for(const e of written)fs.writeFileSync(e.file,e.original,'utf8');
            throw error;
        }
        console.log('Respaldo:',root);
        for(const e of edits)console.log('Integrado:',e.file);
    }
    console.log('JK Control integrado correctamente. Ejecuta npm run build.');
} catch (e) {console.error('No se completó la integración:',e.message);process.exitCode=1;}

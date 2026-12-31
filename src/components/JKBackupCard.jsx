import { uiT } from "../services/i18n";
import {useEffect,useRef,useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {prepareJKBackup,saveJKBackup,verifyAndroidJKBackup,verifyJKBackupFile,markJKBackupVerified} from '../services/jkBackupService';

const android=Capacitor.getPlatform()==='android';

export default function JKBackupCard({disabled,onBusy,onFinish}) {
    const password=useRef(null),repeat=useRef(null),picker=useRef(null),lock=useRef(false),alive=useRef(true);
    const [copy,setCopy]=useState(null);
    const [saved,setSaved]=useState(false);
    const [verified,setVerified]=useState(false);
    const [busy,setBusy]=useState(false);
    const [status,setStatus]=useState('');
    const [error,setError]=useState('');
    const [url,setUrl]=useState('');
    useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
    useEffect(()=>{
        if(!copy||android)return;
        const objectUrl=URL.createObjectURL(copy.file);setUrl(objectUrl);
        return()=>URL.revokeObjectURL(objectUrl);
    },[copy]);
    function clearCredentials(){
        if(password.current)password.current.value='';
        if(repeat.current)repeat.current.value='';
    }
    async function run(fn) {
        if(lock.current||disabled)return;
        lock.current=true;setBusy(true);onBusy(true);setError('');
        try {await fn();}
        catch(e){if(alive.current)setError(e.name==='Error'?e.message:uiT('No pude completar el respaldo. Revisa el almacenamiento.'));}
        finally{lock.current=false;if(alive.current)setBusy(false);onBusy(false);}
    }
    async function saveCopy(value){
        if(!android)return;
        setStatus('Elige dónde guardar la copia cifrada.');
        try{
            const success=await saveJKBackup(value);
            if(!alive.current)return;
            if(success)setSaved(true);
            setStatus(success?'Android guardó el archivo. Puedes comprobarlo seleccionándolo una vez.':'Guardado cancelado. La copia sigue lista para guardar.');
        }catch(e){
            if(alive.current)setStatus('No pude confirmar que este intento guardara un archivo completo. Puedes volver a guardarlo.');
            throw e;
        }
    }
    async function generate(){
        let secret=password.current?.value||'',confirmation=repeat.current?.value||'';
        if(secret.trim().length<12||secret!==confirmation){setError(secret.trim().length<12?uiT('Usa al menos 12 caracteres.'):uiT('Las contraseñas no coinciden.'));return;}
        clearCredentials();
        let prepared;
        try{
            setStatus('Preparando y verificando la copia cifrada…');
            prepared=await prepareJKBackup(secret,confirmation,localStorage.getItem('thetime-theme')||'dark');
        }catch(e){if(alive.current)setStatus('No se generó la copia.');throw e;}finally{secret='';confirmation='';}
        if(!alive.current)return;
        setCopy(prepared);setStatus('Copia cifrada comprobada y lista para guardar.');
        if(android)await saveCopy(prepared);
    }
    async function verify(){
        if(!copy)return;
        setStatus('Comprobando el archivo guardado…');
        const ok=android?await verifyAndroidJKBackup(copy):await verifyJKBackupFile(copy,picker.current?.files?.[0]);
        if(!alive.current)return;
        if(!ok){setStatus('Selección cancelada. Todavía no se verificó el archivo guardado.');return;}
        setSaved(true);setVerified(true);
        const stamp=markJKBackupVerified(copy);
        setStatus('Copia guardada y verificada correctamente.'+(!stamp?' No pude registrar la fecha de verificación.':'')+' Guarda la contraseña aparte y una copia fuera de este celular.');
    }
    function finish(){
        clearCredentials();
        onFinish(verified?'Listo, creé y verifiqué tu copia de seguridad cifrada. Conserva la contraseña aparte.':saved?'Listo, guardé tu copia cifrada. Todavía no comprobé el archivo guardado.':copy?'Preparé una copia cifrada, pero no confirmé que quedara guardada.':'Cancelé la copia de seguridad. No modifiqué tus datos.');
    }
    const blocked=disabled||busy;
    return <section className="jk-action-card jk-fields" aria-busy={busy}>
        <h3>{uiT("Copia de seguridad cifrada")}</h3>
        {!copy?<form className="jk-fields" onSubmit={e=>{e.preventDefault();void run(generate);}}>
            <p className="jk-help">{uiT("Usa al menos 12 caracteres. La contraseña solo se utiliza para cifrar la copia; no se registra en el chat. Si la pierdes, no podrás restaurar este archivo.")}</p>
            <label>{uiT("Nueva contraseña ")}<input required type="password" minLength={12} autoComplete="new-password" ref={password} disabled={blocked}/></label>
            <label>{uiT("Repite la contraseña ")}<input required type="password" minLength={12} autoComplete="new-password" ref={repeat} disabled={blocked}/></label>
            <button className="jk-button" type="submit" disabled={blocked}>{busy?uiT('Generando…'):uiT('Generar y guardar copia')}</button>
        </form>:<>
            <p>{copy.name}</p>
            <p className="jk-help">{copy.info.records}{uiT(" registros · ")}{(copy.file.size/1048576).toFixed(2)} MB</p>
            {!verified&&<>
                {android?<button type="button" className="jk-button" disabled={blocked} onClick={()=>void run(()=>saveCopy(copy))}>{saved?uiT('Guardar otra copia'):uiT('Guardar copia cifrada')}</button>:url&&<a href={url} download={copy.name}>{uiT("Descargar copia cifrada")}</a>}
                {!android&&<label>{uiT("Seleccionar archivo descargado ")}<input ref={picker} type="file" accept=".thetime" disabled={blocked}/></label>}
                <button type="button" className="jk-button jk-secondary" disabled={blocked} onClick={()=>void run(verify)}>{uiT("Verificar archivo guardado")}</button>
            </>}
        </>}
        {status&&<p role="status" className="jk-help">{status}</p>}
        {error&&<p role="alert" className="jk-error">{error}</p>}
        <button type="button" className="jk-button jk-secondary" disabled={blocked} onClick={finish}>{copy?uiT('Terminar'):uiT('Cancelar')}</button>
    </section>;
}

import {jkSettingLabel} from '../services/jkControlService';
export default function JKControlCard({draft,onChange,onConfirm,onCancel,disabled}) {
    const name=['name','assistantName'].includes(draft.key);
    const color=['favoriteColor','assistantColor'].includes(draft.key);
    return <form className="jk-action-card jk-fields" onSubmit={e=>{e.preventDefault();if(!disabled)void onConfirm(null);}}>
        <h3>{name?'Cambiar nombre':color?'Cambiar color':'Cambiar configuración'}</h3>
        <p>{jkSettingLabel(draft.key)}</p>
        {name?<label>Nuevo nombre <input maxLength={draft.key==='assistantName'?24:60} required value={draft.value} disabled={disabled} onChange={e=>onChange({...draft,value:e.target.value})}/></label>:color?<label>Nuevo color <input type="color" value={draft.value} disabled={disabled} onChange={e=>onChange({...draft,value:e.target.value})}/> <strong>{draft.value}</strong></label>:<p>{draft.previous?'Activado':'Desactivado'} → <strong>{draft.value?'Activado':'Desactivado'}</strong></p>}
        {draft.key==='name'&&<p className="jk-help">Si tu perfil está vinculado a una cuenta, se aplicará la sincronización configurada.</p>}
        {!name&&!color&&!draft.value&&['studiesEnabled','specialSectionEnabled'].includes(draft.key)&&<p className="jk-help">Tus datos locales se conservan.</p>}
        <div className="jk-actions">
            <button className="jk-button jk-secondary" type="button" disabled={disabled} onClick={onCancel}>Cancelar</button>
            <button className="jk-button" type="submit" disabled={disabled}>Confirmar cambio</button>
        </div>
    </form>;
}

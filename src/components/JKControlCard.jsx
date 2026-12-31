import { uiT } from "../services/i18n";
import {jkSettingLabel} from '../services/jkControlService';
export default function JKControlCard({draft,onChange,onConfirm,onCancel,disabled}) {
    const name=['name','assistantName'].includes(draft.key);
    const color=['favoriteColor','assistantColor'].includes(draft.key);
    return <form className="jk-action-card jk-fields" onSubmit={e=>{e.preventDefault();if(!disabled)void onConfirm(null);}}>
        <h3>{name?uiT('Cambiar nombre'):color?uiT('Cambiar color'):uiT('Cambiar configuración')}</h3>
        <p>{jkSettingLabel(draft.key)}</p>
        {name?<label>{uiT("Nuevo nombre ")}<input maxLength={draft.key==='assistantName'?24:60} required value={draft.value} disabled={disabled} onChange={e=>onChange({...draft,value:e.target.value})}/></label>:color?<label>{uiT("Nuevo color ")}<input type="color" value={draft.value} disabled={disabled} onChange={e=>onChange({...draft,value:e.target.value})}/> <strong>{draft.value}</strong></label>:<p>{draft.previous?uiT('Activado'):uiT('Desactivado')} → <strong>{draft.value?uiT('Activado'):uiT('Desactivado')}</strong></p>}
        {draft.key==='name'&&<p className="jk-help">{uiT("Si tu perfil está vinculado a una cuenta, se aplicará la sincronización configurada.")}</p>}
        {!name&&!color&&!draft.value&&['studiesEnabled','specialSectionEnabled'].includes(draft.key)&&<p className="jk-help">{uiT("Tus datos locales se conservan.")}</p>}
        <div className="jk-actions">
            <button className="jk-button jk-secondary" type="button" disabled={disabled} onClick={onCancel}>{uiT("Cancelar")}</button>
            <button className="jk-button" type="submit" disabled={disabled}>{uiT("Confirmar cambio")}</button>
        </div>
    </form>;
}

import { uiT } from "../services/i18n";
import {resources,names,display} from '../services/jkAgentCatalog';
const labels={create:'Crear',edit:uiT('Editar'),delete:uiT('Eliminar'),complete:uiT('Completar'),reopen:uiT('Reabrir'),activate:'Activar',send:uiT('Enviar')};
const dates=['date','startDate','endDate','targetDate','openDate','dueDate'];
const times=['time','startTime','endTime','dueTime'];
export default function JKAgentCard({draft,onChange,onConfirm,onCancel,disabled}){
 const spec=resources[draft.resource],editable=['create','edit','send'].includes(draft.op);
 const change=(key,value)=>onChange({...draft,values:{...draft.values,[key]:value}});
 const valid=spec.required.every(k=>String(draft.values[k]||'').trim())&&Object.entries(spec.fields).every(([k,v])=>!Array.isArray(v)||v.includes(draft.values[k]));
 return <form className="jk-action-card jk-fields" onSubmit={e=>{e.preventDefault();if(!disabled&&(!editable||valid))void onConfirm(null);}}>
   <h3>{labels[draft.op]} {draft.label}</h3>
   <p className="jk-record-label">{draft.scopeLabel}{draft.recordTitle?' · '+draft.recordTitle:''}</p>
   <p className="jk-help">{draft.op==='send'?uiT('Al confirmar, se pondrá en cola la carta para tu pareja vinculada.'):draft.op==='delete'?uiT('Esta acción elimina el registro seleccionado.'):uiT('Revisa o corrige los datos. Todavía no se han guardado cambios.')}</p>
   {editable&&Object.entries(spec.fields).map(([key,field])=><label key={key}>{names[key]||key}
    {Array.isArray(field)||key==='course'?<select required={spec.required.includes(key)} disabled={disabled} value={draft.values[key]||''} onChange={e=>change(key,e.target.value)}>
      <option value="">{uiT("Selecciona")}</option>
      {(key==='course'?draft.courseChoices:field).map(value=><option key={value} value={value}>{display[value]||value}</option>)}
    </select>:['description','content'].includes(key)?<textarea required={spec.required.includes(key)} maxLength={key==='content'?3000:1000} disabled={disabled} value={draft.values[key]||''} onChange={e=>change(key,e.target.value)}/>:<input required={spec.required.includes(key)} type={dates.includes(key)?'date':times.includes(key)?'time':key==='credits'?'number':key==='color'?'color':'text'} disabled={disabled} value={draft.values[key]||''} onChange={e=>change(key,e.target.value)}/>}
   </label>)}
   <div className="jk-actions"><button type="button" className="jk-button jk-secondary" disabled={disabled} onClick={onCancel}>{uiT("Cancelar")}</button>
   <button type="submit" className={'jk-button '+(draft.op==='delete'?'jk-danger':'')} disabled={disabled||editable&&!valid}>{draft.op==='send'?uiT('Confirmar envío'):uiT('Confirmar')}</button></div>
 </form>;
}

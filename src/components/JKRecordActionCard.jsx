import { uiT } from "../services/i18n";
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getJKConflicts, conflictSignature } from '../services/jkActionService';

const headings={edit:'Editar registro',delete:'Eliminar registro',complete:'Completar actividad',reopen:'Reabrir actividad'};
const buttons={edit:'Confirmar cambios',delete:uiT('Confirmar eliminación'),complete:'Confirmar finalización',reopen:'Confirmar reapertura'};

export default function JKRecordActionCard({draft,onChange,onConfirm,onCancel,disabled}) {
    const [accepted,setAccepted]=useState(null);
    const conflicts=useLiveQuery(()=>getJKConflicts(draft),[draft]);
    const sign=conflicts?conflictSignature(conflicts):null;
    const editing=draft.op==='edit', event=draft.target==='event', fields=draft.fields;
    function update(key,value) {
        setAccepted(null);
        onChange({...draft,issues:[],fields:{...fields,[key]:value,...(key==='allDay'&&value?{time:'',endTime:''}:{})}});
    }
    return (
        <form className="jk-action-card jk-fields" onSubmit={e=>{
            e.preventDefault();
            if(!disabled&&conflicts&&(!conflicts.length||accepted===sign)) void onConfirm(conflicts.length?sign:null);
        }}>
            <h3>{headings[draft.op]}</h3>
            <p className="jk-record-label">{draft.label}</p>
            {draft.op==='delete'&&<p className="jk-record-warning">{uiT("Se eliminará este registro y sus recordatorios asociados. Esta acción no se puede deshacer desde JK.")}</p>}
            {!editing&&draft.op!=='delete'&&<p className="jk-help">{uiT("Confirma el cambio de estado de esta actividad.")}</p>}
            {editing&&<>
                {Boolean(draft.issues?.length)&&<div className="jk-conflicts" role="status">{draft.issues.map((issue,i)=><p key={i}>{issue}</p>)}</div>}
                <label>{uiT("Título")}<input required maxLength={100} value={fields.title} disabled={disabled} onChange={e=>update('title',e.target.value)}/>
                </label>
                {event?<>
                    <label>{uiT("Fecha")}<input type="date" required value={fields.date} disabled={disabled} onChange={e=>update('date',e.target.value)}/>
                    </label>
                    <label className="jk-switch">
                        <input type="checkbox" checked={fields.allDay} disabled={disabled} onChange={e=>update('allDay',e.target.checked)}/>{uiT("Todo el día (sin hora)")}</label>
                    {!fields.allDay&&<div className="jk-action-time">
                        <label>{uiT("Hora de inicio")}<input type="time" required value={fields.time} disabled={disabled} onChange={e=>update('time',e.target.value)}/>
                        </label>
                        <label>{uiT("Hora final (opcional)")}<input type="time" value={fields.endTime} disabled={disabled} onChange={e=>update('endTime',e.target.value)}/>
                        </label>
                    </div>}
                    <label>{uiT("Descripción")}<textarea maxLength={1000} value={fields.description} disabled={disabled} onChange={e=>update('description',e.target.value)}/>
                    </label>
                    <p className="jk-help">{uiT("Se conserva la configuración de recordatorios existente.")}</p>
                </>:fields.type==='checklist'?<p className="jk-help">{uiT("Puedes cambiar el título sin modificar los elementos ni su estado. Edita los elementos desde Notas.")}</p>:<label>{uiT("Contenido")}<textarea required maxLength={2000} value={fields.content} disabled={disabled} onChange={e=>update('content',e.target.value)}/>
                </label>}
                {fields.category!==undefined&&<label>{uiT("Categoría")}<select value={fields.category} disabled={disabled} onChange={e=>update('category',e.target.value)}>{[['personal','Personal'],['university','Universidad'],['work','Trabajo'],...(!event?[['ideas','Ideas']]:[]),['other','Otros']].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>}
                {Boolean(conflicts?.length)&&<div className="jk-conflicts" role="alert">
                    <strong>{uiT("Posible conflicto de horario")}</strong>
                    {conflicts.map(item=><p key={item.id}>{item.time} · {item.title}</p>)}
                    <label className="jk-switch"><input type="checkbox" checked={accepted===sign} disabled={disabled} onChange={e=>setAccepted(e.target.checked?sign:null)}/>{uiT("Guardar de todas formas")}</label>
                </div>}
            </>}
            <div className="jk-actions">
                <button type="button" className="jk-button jk-secondary" disabled={disabled} onClick={onCancel}>{uiT("Cancelar")}</button>
                <button type="submit" className={'jk-button '+(draft.op==='delete'?'jk-danger':'')} disabled={disabled||!conflicts||Boolean(conflicts.length&&accepted!==sign)}>{buttons[draft.op]}</button>
            </div>
        </form>
    );
}

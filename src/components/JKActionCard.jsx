import { uiT } from "../services/i18n";
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getJKConflicts, conflictSignature, validateJKDraft } from '../services/jkActionService';
import { REMINDERS } from '../services/jkActionParser';

const reminderLabels=[uiT('A la hora'),uiT('5 minutos antes'),uiT('15 minutos antes'),uiT('30 minutos antes'),uiT('1 hora antes'),uiT('2 horas antes'),uiT('1 día antes'),uiT('2 días antes'),uiT('1 semana antes')];

export default function JKActionCard({ draft, onChange, onConfirm, onCancel, disabled }) {
    const conflicts=useLiveQuery(()=>getJKConflicts(draft),[draft]);
    const signature=conflicts ? conflictSignature(conflicts) : null;
    const [accepted,setAccepted]=useState(null);
    const [error,setError]=useState('');
    const event=draft.kind==='event';
    const update=(key,value)=>{
        setAccepted(null);
        setError('');
        onChange({...draft,[key]:value,issues:[]});
    };
    const changeAllDay=checked=>{
        setAccepted(null);
        setError('');
        onChange({...draft,allDay:checked,...(checked?{time:'',endTime:''}:{}),issues:[]});
    };
    const confirm=async e=>{
        e.preventDefault();
        setError('');
        try {
            validateJKDraft(draft);
            await onConfirm(conflicts?.length?signature:null);
        } catch(err) {
            setError(err.message||uiT('No se pudo completar la acción.'));
        }
    };
    return (
        <form className="jk-action-card jk-fields" onSubmit={confirm}>
            <h3>{event?uiT('Nueva actividad'):uiT('Nueva ')+(draft.type==='checklist'?uiT('lista'):uiT('nota'))}</h3>
            <p className="jk-help">{uiT("Revisa o corrige los datos. Aún no se ha guardado nada.")}</p>
            {(draft.issues||[]).map((issue,i)=><p className="jk-help" key={i}>{issue}</p>)}
            <label>{uiT("Título")}<input required maxLength={100} value={draft.title} onChange={e=>update('title',e.target.value)} disabled={disabled}/>
            </label>
            {event?(
                <>
                    <label>{uiT("Fecha")}<input type="date" required value={draft.date} onChange={e=>update('date',e.target.value)} disabled={disabled}/>
                    </label>
                    <label className="jk-switch">
                        <input type="checkbox" checked={draft.allDay} disabled={disabled} onChange={e=>changeAllDay(e.target.checked)}/>{uiT("Todo el día (sin hora)")}</label>
                    {!draft.allDay&&(
                        <div className="jk-action-time">
                            <label>{uiT("Hora de inicio")}<input type="time" required value={draft.time} onChange={e=>update('time',e.target.value)} disabled={disabled}/>
                            </label>
                            <label>{uiT("Hora final (opcional)")}<input type="time" value={draft.endTime} onChange={e=>update('endTime',e.target.value)} disabled={disabled}/>
                            </label>
                        </div>
                    )}
                    <label>{uiT("Descripción (opcional)")}<textarea value={draft.description} maxLength={1000} onChange={e=>update('description',e.target.value)} disabled={disabled}/>
                    </label>
                    <label className="jk-switch">
                        <input type="checkbox" checked={draft.reminderEnabled} disabled={disabled}
                            onChange={e=>update('reminderEnabled',e.target.checked)}/>{uiT("Recordatorio")}</label>
                    {draft.reminderEnabled&&(
                        <label>{uiT("Cuándo avisar")}<select value={draft.reminderMinutes} onChange={e=>update('reminderMinutes',Number(e.target.value))} disabled={disabled}>
                                {REMINDERS.map((value,i)=><option value={value} key={value}>{reminderLabels[i]}</option>)}
                            </select>
                            {draft.allDay&&<small>{uiT("Las actividades sin hora usan las 09:00 como referencia.")}</small>}
                        </label>
                    )}
                    {Boolean(conflicts?.length)&&(
                        <div className="jk-conflicts" role="alert">
                            <strong>{uiT("Posible conflicto de horario")}</strong>
                            {conflicts.map(item=><p key={item.id}>{item.time} · {item.title}</p>)}
                            <label className="jk-switch">
                                <input type="checkbox" checked={accepted===signature}
                                    onChange={e=>setAccepted(e.target.checked?signature:null)} disabled={disabled}/>{uiT("Guardar de todas formas")}</label>
                        </div>
                    )}
                </>
            ):(
                <>
                    <label>{uiT("Tipo")}<select value={draft.type} onChange={e=>update('type',e.target.value)} disabled={disabled}>
                            <option value="text">{uiT("Texto")}</option><option value="checklist">{uiT("Lista")}</option>
                        </select>
                    </label>
                    <label>{draft.type==='checklist'?uiT('Elementos (uno por línea)'):uiT('Contenido')}
                        <textarea required maxLength={2000} value={draft.content} onChange={e=>update('content',e.target.value)} disabled={disabled}/>
                    </label>
                </>
            )}
            <label>{uiT("Categoría")}<select value={draft.category} onChange={e=>update('category',e.target.value)} disabled={disabled}>
                    <option value="personal">Personal</option><option value="university">{uiT("Estudios")}</option>
                    <option value="work">{uiT("Trabajo")}</option>{!event&&<option value="ideas">Ideas</option>}<option value="other">{uiT("Otros")}</option>
                </select>
            </label>
            {error&&<p className="jk-error" role="alert">{error}</p>}
            <div className="jk-actions">
                <button type="button" className="jk-button jk-secondary" disabled={disabled} onClick={onCancel}>{uiT("Cancelar")}</button>
                <button type="submit" className="jk-button" disabled={disabled||!conflicts||Boolean(conflicts.length&&accepted!==signature)}>{uiT("Confirmar y guardar")}</button>
            </div>
        </form>
    );
}

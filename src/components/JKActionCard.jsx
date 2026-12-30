import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getJKConflicts, conflictSignature, validateJKDraft } from '../services/jkActionService';
import { REMINDERS } from '../services/jkActionParser';

const reminderLabels=['A la hora','5 minutos antes','15 minutos antes','30 minutos antes','1 hora antes','2 horas antes','1 día antes','2 días antes','1 semana antes'];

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
            setError(err.message||'No se pudo completar la acción.');
        }
    };
    return (
        <form className="jk-action-card jk-fields" onSubmit={confirm}>
            <h3>{event?'Nueva actividad':'Nueva '+(draft.type==='checklist'?'lista':'nota')}</h3>
            <p className="jk-help">Revisa o corrige los datos. Aún no se ha guardado nada.</p>
            {(draft.issues||[]).map((issue,i)=><p className="jk-help" key={i}>{issue}</p>)}
            <label>Título
                <input required maxLength={100} value={draft.title} onChange={e=>update('title',e.target.value)} disabled={disabled}/>
            </label>
            {event?(
                <>
                    <label>Fecha
                        <input type="date" required value={draft.date} onChange={e=>update('date',e.target.value)} disabled={disabled}/>
                    </label>
                    <label className="jk-switch">
                        <input type="checkbox" checked={draft.allDay} disabled={disabled} onChange={e=>changeAllDay(e.target.checked)}/>Todo el día (sin hora)
                    </label>
                    {!draft.allDay&&(
                        <div className="jk-action-time">
                            <label>Hora de inicio
                                <input type="time" required value={draft.time} onChange={e=>update('time',e.target.value)} disabled={disabled}/>
                            </label>
                            <label>Hora final (opcional)
                                <input type="time" value={draft.endTime} onChange={e=>update('endTime',e.target.value)} disabled={disabled}/>
                            </label>
                        </div>
                    )}
                    <label>Descripción (opcional)
                        <textarea value={draft.description} maxLength={1000} onChange={e=>update('description',e.target.value)} disabled={disabled}/>
                    </label>
                    <label className="jk-switch">
                        <input type="checkbox" checked={draft.reminderEnabled} disabled={disabled}
                            onChange={e=>update('reminderEnabled',e.target.checked)}/>Recordatorio
                    </label>
                    {draft.reminderEnabled&&(
                        <label>Cuándo avisar
                            <select value={draft.reminderMinutes} onChange={e=>update('reminderMinutes',Number(e.target.value))} disabled={disabled}>
                                {REMINDERS.map((value,i)=><option value={value} key={value}>{reminderLabels[i]}</option>)}
                            </select>
                            {draft.allDay&&<small>Las actividades sin hora usan las 09:00 como referencia.</small>}
                        </label>
                    )}
                    {Boolean(conflicts?.length)&&(
                        <div className="jk-conflicts" role="alert">
                            <strong>Posible conflicto de horario</strong>
                            {conflicts.map(item=><p key={item.id}>{item.time} · {item.title}</p>)}
                            <label className="jk-switch">
                                <input type="checkbox" checked={accepted===signature}
                                    onChange={e=>setAccepted(e.target.checked?signature:null)} disabled={disabled}/>
                                Guardar de todas formas
                            </label>
                        </div>
                    )}
                </>
            ):(
                <>
                    <label>Tipo
                        <select value={draft.type} onChange={e=>update('type',e.target.value)} disabled={disabled}>
                            <option value="text">Texto</option><option value="checklist">Lista</option>
                        </select>
                    </label>
                    <label>{draft.type==='checklist'?'Elementos (uno por línea)':'Contenido'}
                        <textarea required maxLength={2000} value={draft.content} onChange={e=>update('content',e.target.value)} disabled={disabled}/>
                    </label>
                </>
            )}
            <label>Categoría
                <select value={draft.category} onChange={e=>update('category',e.target.value)} disabled={disabled}>
                    <option value="personal">Personal</option><option value="university">Estudios</option>
                    <option value="work">Trabajo</option>{!event&&<option value="ideas">Ideas</option>}<option value="other">Otros</option>
                </select>
            </label>
            {error&&<p className="jk-error" role="alert">{error}</p>}
            <div className="jk-actions">
                <button type="button" className="jk-button jk-secondary" disabled={disabled} onClick={onCancel}>Cancelar</button>
                <button type="submit" className="jk-button" disabled={disabled||!conflicts||Boolean(conflicts.length&&accepted!==signature)}>
                    Confirmar y guardar
                </button>
            </div>
        </form>
    );
}

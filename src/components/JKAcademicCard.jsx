import { REMINDERS } from '../services/jkActionParser';

const labels=['A la hora','5 minutos antes','15 minutos antes','30 minutos antes','1 hora antes','2 horas antes','1 día antes','2 días antes','1 semana antes'];

export default function JKAcademicCard({draft,onChange,onConfirm,onCancel,disabled}) {
    const update=(key,value)=>onChange({...draft,[key]:value,issues:[]});
    return <form className="jk-action-card jk-fields" onSubmit={e=>{e.preventDefault();if(!disabled)void onConfirm(null);}}>
        <h3>Nueva actividad académica</h3>
        <p className="jk-help">Ciclo: {draft.cycleName}. Se guardará en Universidad y en tu agenda cuando confirmes.</p>
        {(draft.issues||[]).map((issue,i)=><p className="jk-help" key={i}>{issue}</p>)}
        <label>Curso
            <select required value={draft.courseId} disabled={disabled} onChange={e=>update('courseId',e.target.value?Number(e.target.value):'')}>
                <option value="">Selecciona un curso</option>
                {draft.courses.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}
            </select>
        </label>
        <label>Tipo
            <select value={draft.type} disabled={disabled} onChange={e=>update('type',e.target.value)}>
                <option value="task">Tarea</option><option value="assignment">Trabajo</option><option value="project">Proyecto</option><option value="exam">Examen</option>
            </select>
        </label>
        <label>Título <input required maxLength={150} value={draft.title} disabled={disabled} onChange={e=>update('title',e.target.value)}/></label>
        <label>Fecha de entrega <input type="date" required value={draft.date} disabled={disabled} onChange={e=>update('date',e.target.value)}/></label>
        <label>Hora (opcional) <input type="time" value={draft.time} disabled={disabled} onChange={e=>update('time',e.target.value)}/></label>
        <label>Descripción (opcional) <textarea maxLength={1000} value={draft.description} disabled={disabled} onChange={e=>update('description',e.target.value)}/></label>
        <label className="jk-switch"><input type="checkbox" checked={draft.reminderEnabled} disabled={disabled} onChange={e=>update('reminderEnabled',e.target.checked)}/>Recordatorio</label>
        {draft.reminderEnabled&&<label>Cuándo avisar
            <select value={draft.reminderMinutes} disabled={disabled} onChange={e=>update('reminderMinutes',Number(e.target.value))}>
                {REMINDERS.map((v,i)=><option value={v} key={v}>{labels[i]}</option>)}
            </select>
            {!draft.time&&<small>Los avisos sin hora usan las 09:00 como referencia.</small>}
        </label>}
        <div className="jk-actions">
            <button className="jk-button jk-secondary" type="button" disabled={disabled} onClick={onCancel}>Cancelar</button>
            <button className="jk-button" type="submit" disabled={disabled}>Confirmar y guardar</button>
        </div>
    </form>;
}

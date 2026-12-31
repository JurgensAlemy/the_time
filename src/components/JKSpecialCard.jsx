import { uiT } from "../services/i18n";
const types={wish:uiT('Nuevo deseo'),moment:uiT('Nuevo recuerdo'),date:uiT('Nueva fecha especial')};
const categories={
    wish:[['travel',uiT('Viajes')],['date',uiT('Citas')],['shopping',uiT('Compras')],['experience',uiT('Experiencias')],['other',uiT('Otros')]],
    date:[['anniversary',uiT('Aniversario')],['birthday',uiT('Cumpleaños')],['romantic',uiT('Romántica')],['celebration',uiT('Celebración')],['other','Otra']],
};
const days=[[0,uiT('El mismo día')],[1,uiT('1 día antes')],[3,uiT('3 días antes')],[7,'7 días antes']];

export default function JKSpecialCard({draft,onChange,onConfirm,onCancel,disabled}) {
    const update=(key,value)=>onChange({...draft,[key]:value,issues:[]});
    const opts=categories[draft.type];
    const isDate=draft.type==='date';
    return <form className="jk-action-card jk-fields" onSubmit={e=>{e.preventDefault();if(!disabled)void onConfirm(null);}}>
        <h3>{types[draft.type]}</h3>
        <p className="jk-help">{uiT("Apartado especial local. No se enviará a tu pareja.")}</p>
        {(draft.issues||[]).map((issue,i)=><p className="jk-help" key={i}>{issue}</p>)}
        <label>{uiT("Título ")}<input required maxLength={draft.type==='wish'?100:150} value={draft.title} disabled={disabled} onChange={e=>update('title',e.target.value)}/></label>
        <label>{draft.type==='wish'?uiT('Fecha objetivo (opcional)'):uiT('Fecha')} <input type="date" required={draft.type!=='wish'} value={draft.date} disabled={disabled} onChange={e=>update('date',e.target.value)}/></label>
        <label>{uiT("Descripción (opcional) ")}<textarea maxLength={3000} value={draft.description} disabled={disabled} onChange={e=>update('description',e.target.value)}/></label>
        {opts&&<label>{uiT("Categoría ")}<select value={draft.category} disabled={disabled} onChange={e=>update('category',e.target.value)}>
            {opts.map(([key,label])=><option value={key} key={key}>{label}</option>)}
        </select></label>}
        {draft.type==='moment'&&<p className="jk-help">{uiT("Podrás añadir una foto después desde Momentos.")}</p>}
        {isDate&&<>
            <label className="jk-switch"><input type="checkbox" checked={draft.annual} disabled={disabled} onChange={e=>update('annual',e.target.checked)}/>{uiT("Repetir cada año")}</label>
            <label className="jk-switch"><input type="checkbox" checked={draft.reminderEnabled} disabled={disabled} onChange={e=>update('reminderEnabled',e.target.checked)}/>{uiT("Recordatorios")}</label>
            {draft.reminderEnabled&&<>
                <label>{uiT("Hora de aviso ")}<input type="time" required value={draft.reminderTime} disabled={disabled} onChange={e=>update('reminderTime',e.target.value)}/></label>
                {days.map(([day,label])=><label className="jk-switch" key={day}><input type="checkbox" checked={draft.reminderDays.includes(day)} disabled={disabled} onChange={e=>update('reminderDays',e.target.checked?[...draft.reminderDays,day]:draft.reminderDays.filter(x=>x!==day))}/>{label}</label>)}
            </>}
        </>}
        <div className="jk-actions">
            <button className="jk-button jk-secondary" type="button" disabled={disabled} onClick={onCancel}>{uiT("Cancelar")}</button>
            <button className="jk-button" type="submit" disabled={disabled||Boolean(isDate&&draft.reminderEnabled&&!draft.reminderDays.length)}>{uiT("Confirmar y guardar")}</button>
        </div>
    </form>;
}

import { uiT, uiLocale } from "../services/i18n";
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getJKAgendaRows } from '../services/jkActionService';

const dateLabel=d=>{
    const [year,month,day]=d.split('-').map(Number);
    return new Intl.DateTimeFormat(uiLocale(),{weekday:'short',day:'numeric',month:'short'}).format(new Date(year,month-1,day,12));
};

export default function JKLiveAgendaCard({query,onClose,onLoaded}){
    const [limit,setLimit]=useState(4);
    const loaded=useRef(false);
    const result=useLiveQuery(async()=>{
        try{return {rows:await getJKAgendaRows(query)};}
        catch{return {error:true};}
    },[query.start,query.end,query.pendingOnly],null);
    useEffect(()=>{
        setLimit(4);loaded.current=false;
    },[query.start,query.end,query.pendingOnly]);
    useEffect(()=>{
        if(result&&!loaded.current){loaded.current=true;onLoaded?.();}
    },[result,onLoaded]);
    const rows=result?.rows||[];
    return <section className="jk-action-card" aria-label={uiT("Agenda en directo")} style={{marginBlock:'8px',padding:'12px'}}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}>
            <div><strong>{uiT("Agenda en directo")}</strong><div className="jk-help">{query.label}</div></div>
            <button type="button" className="jk-button jk-secondary" onClick={onClose} aria-label={uiT("Cerrar vista de agenda")} style={{padding:'5px 10px',minHeight:32}}>{uiT("Cerrar")}</button>
        </div>
        {!result?<p className="jk-help">{uiT("Consultando tus datos…")}</p>:result.error?<p className="jk-error">{uiT("No pude consultar la agenda.")}</p>:<>
            <p className="jk-help" style={{marginBlock:'8px'}}>{rows.length} {rows.length===1?uiT('actividad'):uiT('actividades')}{uiT(" · datos actuales de Agenda")}</p>
            {!rows.length?<p>{uiT("Sin actividades para este período.")}</p>:<div style={{display:'grid',gap:8}}>
                {rows.slice(0,limit).map(event=><article key={event.id} style={{border:'1px solid color-mix(in srgb,currentColor 14%,transparent)',borderRadius:12,padding:'9px 12px',display:'grid',gap:3}}>
                    <strong style={{overflowWrap:'anywhere'}}>{event.title}</strong>
                    <small className="jk-help">{dateLabel(event.date)} · {event.time||uiT('Sin hora')}{event.endTime?' – '+event.endTime:''}</small>
                    {event.status==='completed'&&<small style={{color:'#22c55e'}}>{uiT("Completada")}</small>}
                </article>)}
            </div>}
            {rows.length>limit&&<button type="button" className="jk-button jk-secondary" onClick={()=>setLimit(v=>v+4)} style={{marginTop:8}}>{uiT("Ver más actividades")}</button>}
        </>}
    </section>;
}

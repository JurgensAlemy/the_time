import {resolveContextualEdit,runtimeScope} from './jkRuntimeService';
import {getJKState,getJKProfileContext} from './jkMemoryService';
import {answerJKKnownQuestion} from './jkKnowledgeService';
import {explicitLocalQuery,likelyAppOrder,quickJKConversation} from './jkConversation';
import {interpretJKIntent} from './jkIntentRouter';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { db } from './database';
import { createEvent, getEvents, getEventById, updateEvent, deleteEvent, completeEvent, reopenEvent } from './eventService';
import { createNote, getNotes, getNoteById, updateNote, deleteNote } from './noteService';
import { getProfile } from './profileService';
import { naturalJK, joinSpoken } from './jkResponseStyle';
import { inferJKSpecial, processJKSpecial, executeJKSpecial } from './jkSpecialService';
import { inferJKUniversity, processJKUniversity, executeJKAcademic, getJKClassesOnDate } from './jkUniversityService';
import { REMINDERS, validDate, validTime, normalized, inferJKAction, reviseJKDraft, commandText, parseJKDate, applyJKRecordChanges, isJKAppRequest } from './jkActionParser';

const limit = (text,max) => String(text ?? '').trim().slice(0,max);
const EVENT_CATEGORIES=['personal','university','work','other'];
const NOTE_CATEGORIES=['personal','university','work','ideas','other'];

function dateLabel(date) {
    if (!validDate(date)) return date || 'Sin fecha';
    const [y,m,d]=date.split('-').map(Number);
    return new Intl.DateTimeFormat('es-PE',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(y,m-1,d,12));
}
function spokenTime(time) {
    if(!validTime(time))return time||'Todo el día';
    const [h,m]=time.split(':').map(Number);
    const part=h<12?'de la mañana':h<19?'de la tarde':'de la noche';
    return (h%12||12)+(m?' y '+m:'')+' '+part;
}
function eventLabel(event) { return (event.time ? spokenTime(event.time) : 'Todo el día') + (event.endTime ? ' hasta las '+spokenTime(event.endTime):''); }

async function visibleEvents() {
    const [events,profile,cycles,tasks]=await Promise.all([
        getEvents(),getProfile(),db.cycles.toArray(),db.academicTasks.toArray(),
    ]);
    const cycleMap=new Map(cycles.map(row=>[Number(row.id),row]));
    const taskMap=new Map(tasks.map(row=>[Number(row.id),row]));
    return events.filter(event=>{
        if (event.archivedAt) return false;
        if (event.source!=='academicTask') return true;
        if (!profile?.studiesEnabled) return false;
        const task=taskMap.get(Number(event.academicTaskId));
        const cycle=task?cycleMap.get(Number(task.cycleId)):null;
        return Boolean(task && cycle && !cycle.archivedAt);
    });
}

export async function getJKAgendaRows({start,end,pendingOnly}) {
    return (await visibleEvents())
        .filter(e=>validDate(e.date)&&e.date>=start&&e.date<=end&&(!pendingOnly||e.status!=='completed'))
        .sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''));
}

export async function readJKAgenda(query,personality='cercano') {
    const {start,end,label,pendingOnly}=query;
    const events=await getJKAgendaRows(query);
    if (!events.length) return naturalJK('No tienes actividades '+(pendingOnly?'pendientes ':'')+'en tu agenda para '+label+'.',personality,1);
    const count=events.length===1?'una actividad':events.length+' actividades';
    const intro=(label==='hoy'||label==='mañana'?label.charAt(0).toUpperCase()+label.slice(1):'Para '+label)+' tienes '+count+(pendingOnly?' pendiente'+(events.length===1?'':'s'):'');
    if(query.countOnly)return naturalJK(intro+'.',personality);
    const groups=new Map();
    for(const e of events.slice(0,8)){
        const line=limit(e.title,100)+(e.time?', a las '+eventLabel(e):', sin hora definida')+(e.status==='completed'?' (completada)':'');
        if(!groups.has(e.date))groups.set(e.date,[]);
        groups.get(e.date).push(line);
    }
    const lines=[...groups].map(([day,values])=>(start!==end?dateLabel(day)+': ':'')+joinSpoken(values)+'.');
    return naturalJK(intro+(events.length===1?': ':'. Mira, son estas:\n')+lines.join('\n')+(events.length>8?'\nPuedes ver las demás en la tarjeta de agenda.':''),personality);

}

export async function readJKNotes(search,detailsRequested=false,personality='cercano',countOnly=false) {
    const notes=await getNotes();
    const query=normalized(search).trim();
    const exact=query?notes.filter(note=>normalized(note.title).trim()===query):[];
    const found=exact.length?exact:notes.filter(note=> !query || normalized([note.title,note.content,...(note.items||[]).map(i=>i.text)].join(' ')).includes(query));
    if (!found.length) return naturalJK(query?'No encontré ninguna nota que coincida con «'+limit(search,80)+'».':'Todavía no tienes notas guardadas.',personality,1);
    if(countOnly)return naturalJK('Tienes '+(found.length===1?'una nota':found.length+' notas')+' guardada'+(found.length===1?'':'s')+'.',personality);
    if(found.length===1&&(query||detailsRequested)){
        const note=found[0],name=limit(note.title||'Sin título',100);
        let details;
        if(note.type==='checklist'){
            const items=note.items||[];
            details=items.length?'tu lista «'+name+'» contiene '+joinSpoken(items.slice(0,12).map(i=>limit(i.text,70)+(i.completed?' (marcado)':'')))+'.'+(items.length>12?' Te mencioné los primeros doce elementos.':''):'tu lista «'+name+'» está vacía.';
        }else details=note.content?'en «'+name+'» tienes escrito: '+limit(note.content,1000)+(String(note.content).length>1000?'… (contenido abreviado)':''):'tu nota «'+name+'» no tiene contenido.';
        return naturalJK(details[0].toUpperCase()+details.slice(1),personality,2);
    }
    if(!query&&!detailsRequested)return naturalJK(found.length===1?'Tienes una nota guardada, se llama «'+limit(found[0].title||'Sin título',100)+'».':'Tienes '+found.length+' notas guardadas. '+joinSpoken(found.slice(0,8).map(note=>'«'+limit(note.title||'Sin título',100)+'»'))+'.'+(found.length>8?' Te mencioné las primeras ocho.':''),personality);
    return naturalJK('Tienes '+found.length+' '+(found.length===1?'nota':'notas')+(query?' que coinciden con tu búsqueda':' guardadas')+':\n'+found.slice(0,8).map(note=>{
        const details=note.type==='checklist'?(note.items||[]).map(i=>i.text+(i.completed?' (marcado)':'')).join(', '):note.content;
        return '• '+limit(note.title||'Sin título',100)+((query||detailsRequested)&&details?': '+limit(details,130):'');
    }).join('\n')+(found.length>8?'\nTe mostré las primeras ocho.':''),personality,1);
}

function overlap(draft,event) {
    if (draft.allDay || !validTime(draft.time) || !validTime(event.time)) return false;
    if (draft.time===event.time) return true;
    const aEnd=validTime(draft.endTime)&&draft.endTime>draft.time?draft.endTime:null;
    const bEnd=validTime(event.endTime)&&event.endTime>event.time?event.endTime:null;
    if (bEnd && event.time<=draft.time && draft.time<bEnd) return true;
    if (aEnd && draft.time<=event.time && event.time<aEnd) return true;
    return false;
}

export async function getJKConflicts(draft) {
    const editing=draft?.kind==='record'&&draft.target==='event'&&draft.op==='edit';
    const fields=editing?draft.fields:draft;
    if(!fields||(!editing&&fields.kind!=='event')||!validDate(fields.date)||fields.allDay||!validTime(fields.time))return [];
    const [events,classes]=await Promise.all([visibleEvents(),getJKClassesOnDate(fields.date)]);
    return [
        ...events.filter(e=>(!editing||Number(e.id)!==Number(draft.id))&&e.date===fields.date&&e.status!=='completed'&&overlap(fields,e)),
        ...classes.filter(e=>overlap(fields,e)),
    ].map(e=>({id:e.id,title:limit(e.title,100),time:eventLabel(e),updatedAt:e.updatedAt||''}));
}

export const conflictSignature = conflicts => JSON.stringify(conflicts.map(e=>[e.id,e.title,e.time,e.updatedAt]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));

export function validateJKDraft(draft, now=new Date()) {
    if (!draft || !['event','note'].includes(draft.kind)) throw new Error('No hay una acción válida.');
    const title=String(draft.title??'').trim();
    if (!title || title.length>100) throw new Error('Escribe un título de hasta 100 caracteres.');
    if (draft.kind==='note') {
        const content=String(draft.content??'').trim();
        if (!content||content.length>2000) throw new Error('Escribe contenido de 1 a 2000 caracteres.');
        const type=draft.type==='checklist'?'checklist':'text';
        if (type==='checklist' && content.split(/\r?\n/).filter(s=>s.trim()).length>30) throw new Error('La lista admite hasta 30 elementos.');
        return {title,content:type==='text'?content:'',category:NOTE_CATEGORIES.includes(draft.category)?draft.category:'personal',
            type,color:'#8b7cf6',items:type==='checklist'?content.split(/\r?\n/).map(t=>t.trim()).filter(Boolean).map(text=>({id:crypto.randomUUID(),text,completed:false})):[],
            reminderEnabled:false,reminderDate:'',reminderTime:''};
    }
    if (!validDate(draft.date)) throw new Error('Selecciona una fecha válida.');
    const time=draft.allDay?'':String(draft.time??'');
    const endTime=draft.allDay?'':String(draft.endTime??'');
    if (!draft.allDay&&!validTime(time)) throw new Error('Confirma una hora válida o selecciona Todo el día.');
    if (endTime&&(!validTime(endTime)||endTime<=time)) throw new Error('La hora final debe ser posterior a la inicial.');
    const minutes=Number(draft.reminderMinutes);
    if (draft.reminderEnabled&&!REMINDERS.includes(minutes)) throw new Error('Selecciona un recordatorio válido.');
    if (draft.reminderEnabled) {
        const at=new Date(draft.date+'T'+(time||'09:00')+':00').getTime()-minutes*60000;
        if (!Number.isFinite(at)||at<=now.getTime()) throw new Error('La hora del recordatorio debe estar en el futuro.');
    }
    return {title,description:limit(draft.description,1000),category:EVENT_CATEGORIES.includes(draft.category)?draft.category:'personal',
        date:draft.date,time,endTime,location:'',priority:'normal',reminders:draft.reminderEnabled?[minutes]:[],allDay:!time};
}

// Acción real: solo se invoca desde el botón de confirmación.
export async function executeJKDraft(draft, acceptedConflicts=null) {
    if(draft?.kind==='special')return executeJKSpecial(draft);
    if(draft?.kind==='academic')return executeJKAcademic(draft);
    if(draft?.kind==='record')return executeJKRecord(draft,acceptedConflicts);
    const data=validateJKDraft(draft);
    if (draft.kind==='note') {
        let saved;
        try {
            const id=await createNote(data);
            saved=await getNoteById(id);
            if(!saved) throw new Error('No pude verificar la nota.');
        } catch (cause) {
            const failure=new Error('No pude verificar si la nota quedó guardada. Revisa Notas antes de volver a intentarlo.',{cause});
            failure.uncertain=true;
            throw failure;
        }
        return 'Guardé '+(data.type==='checklist'?'la lista':'la nota')+' «'+saved.title+'» en Notas.';
    }
    const conflicts=await getJKConflicts(draft);
    if (conflicts.length&&acceptedConflicts!==conflictSignature(conflicts)) {
        throw new Error('Hay actividades coincidentes. Revisa y acepta el aviso antes de guardar.');
    }
    let id,saved;
    try {
        id=await createEvent(data);
        saved=await getEventById(id);
        if(!saved)throw new Error('No pude verificar la actividad.');
    } catch (cause) {
        const failure=new Error('No pude verificar si la actividad quedó guardada. Revisa Agenda antes de volver a intentarlo.',{cause});
        failure.uncertain=true;
        throw failure;
    }
    let reply='Guardé «'+saved.title+'» en tu agenda para '+dateLabel(saved.date)+' a las '+spokenTime(saved.time)+'.';
    if (!saved.time) reply='Guardé «'+saved.title+'» en tu agenda para '+dateLabel(saved.date)+' (todo el día).';
    if(data.reminders.length) {
        let verified=false;
        if(Capacitor.isNativePlatform()) {
            try {
                const pending=await LocalNotifications.getPending();
                verified=pending.notifications.some(n=>n.extra?.type!=='specialDate'&&Number(n.extra?.eventId)===Number(id));
            } catch { /* La actividad existe; no afirmar que el aviso se programó. */ }
        }
        reply+=verified?' El recordatorio figura entre las notificaciones pendientes.':' La actividad está guardada, pero no pude confirmar la programación del aviso. Revísalo en Agenda.';
    }
    return reply;
}

// Las acciones sobre registros existentes usan un identificador real y una instantánea.
const safeEvent = e => !e.archivedAt && !e.seriesId && e.source!=='academicTask' && !e.academicTaskId && (!e.source || e.source==='manual' || e.source==='personal');
const keyTitle = value => normalized(value).trim().replace(/^[«"“]+|[»"”]+$/g,'').replace(/\s+/g,' ');
async function readJKEventDetail(selector,personality) {
    const events=await visibleEvents(),query=keyTitle(selector);
    const exact=events.filter(e=>keyTitle(e.title)===query);
    const words=v=>normalized(v).replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/).filter(Boolean);
    const phrase=' '+words(query).join(' ')+' ';
    // Read-only: speech may add stray words. Only return an exact title contained in the phrase.
    // Never use this wider match for a mutation.
    const matches=exact.length?exact:events.filter(e=>{
        const title=words(e.title).join(' ');
        return title.length>=3&&phrase.includes(' '+title+' ');
    });
    if(!matches.length)return naturalJK('No encontré una actividad con ese título en tu agenda. Dime su nombre exacto.',personality,1);
    if(matches.length!==1)return 'Encontré varias actividades que podrían coincidir: '+matches.slice(0,5).map(e=>recordLabel(e,'event')).join('; ')+'. ¿Cuál quieres consultar?';
    const e=matches[0];
    return naturalJK('Encontré «'+limit(e.title,100)+'» en tu agenda para el '+dateLabel(e.date)+(e.time?', a las '+eventLabel(e):', sin hora definida')+'. Está '+(e.status==='completed'?'completada':'pendiente')+'.'+(e.description?' Descripción: '+limit(e.description,500):''),personality,2);
}
function missingDraftQuestion(draft) {
    if(draft.kind==='event') {
        if(!draft.title)return '¿Cómo se llamará la actividad? Puedes decirme «se llama...» y su nombre.';
        if(!draft.date)return '¿Para qué día quieres agendarla?';
        if(!draft.time&&!draft.allDay)return '¿A qué hora? También puedes decir «todo el día».';
    }
    return 'Revisa la tarjeta y confirma cuando esté lista.';
}
const snapshot = row => JSON.stringify(row);
const recordLabel = (row,target) => '«'+limit(row.title,100)+'»'+(target==='event'?' — '+dateLabel(row.date)+', '+eventLabel(row):'');

// Los títulos se resuelven en la base real, no en el texto predicho por el modelo.
function editTail(value){
    const txt=String(value||'').trim().replace(/^\s*[,;]\s*/,'').replace(/^y\s+/i,'');
    const q=normalized(txt);
    const move=/^(?:muevela|muevelo|mueve|muevas|pasala|pasalo|pasa|trasladala|trasladalo|reprogramala|reprogramalo|reprograma|posponla|posponlo|pospon|cambia(?:le)?(?: su)?(?: el)? (?:horario|hora))\s+(?:a|para)\s+/.exec(q);
    if(move){
        const rest=txt.slice(move[0].length);
        if(/^(?:las?\s+|\d{1,2}(?::|\s|$)|mediodia|medianoche)/.test(normalized(rest)))return 'cambia la hora a '+rest;
        if(parseJKDate(rest).value)return 'cambia la fecha a '+rest;
    }
    return txt;
}
function splitStoredTitle(selector,records){
    const value=String(selector||'').trim().replace(/^(?:(?:que (?:tiene|lleva) (?:de|como) (?:titulo|nombre)|(?:con|de) (?:el )?(?:titulo|nombre)|llamad[ao]|titulad[ao])\s*[:\s]+)+/i,'').replace(/^[«"“]/,'');
    const q=normalized(value);
    const proposals=[];
    for(const row of records){
        const title=keyTitle(row.title);
        if(!title||!q.startsWith(title))continue;
        let tail=value.slice(title.length).trim().replace(/^[»"”]\s*/,'');
        if(!tail||!/^\s|^[»"”]/.test(value.slice(title.length)))continue;
        // "X a Y y muévela..." = nuevo título + cambio de horario; no coincidencia difusa.
        let instructions='';
        const connector=/^(?:a|por)\s+/.exec(normalized(tail));
        if(connector){
            tail=tail.slice(connector[0].length);
            const time=/^(?:las?\s+|\d{1,2}:\d{2}|mediodia|medianoche)/.test(normalized(tail));
            const date=!time&&/^(?:hoy|manana|pasado manana|(?:el )?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))\b/.test(normalized(tail));
            if(time)instructions='cambia la hora a '+tail;
            else if(date)instructions='cambia la fecha a '+tail;
            else{
                const split=/\s+y\s+(?=(?:muev|pas[ao]|traslad|reprogram|pospon|cambi|modific|pon))/i.exec(normalized(tail));
                const newTitle=(split?tail.slice(0,split.index):tail).trim();
                if(!newTitle||newTitle.length>100)continue;
                instructions='cambia el título a '+newTitle+(split?' y '+editTail(tail.slice(split.index+split[0].length)):'');
            }
        }else{
            const edited=editTail(tail);
            if(edited!==tail||/^(?:y\s+)?(?:cambia|modifica|ponle|pon|que se llame|renombra)\b/.test(normalized(tail)))instructions=edited;
        }
        if(instructions)proposals.push({row,title,instructions});
    }
    if(!proposals.length)return null;
    const longest=Math.max(...proposals.map(v=>v.title.length)),best=proposals.filter(v=>v.title.length===longest);
    return {matches:best.map(v=>v.row),instructions:best[0].instructions};
}
async function prepareJKRecord(result) {
    const {target,op}=result;
    if(target==='note'&&['complete','reopen'].includes(op))return {text:'Completar o reabrir se aplica a las actividades de agenda. Para marcar un elemento de una lista, abre Notas.'};
    if(!result.selector)return {text:'Indícame el título exacto de '+(target==='note'?'la nota':'la actividad')+' que quieres '+({delete:'eliminar',edit:'editar',complete:'completar',reopen:'reabrir'}[op])+'.'};
    const records=target==='event'?await visibleEvents():await getNotes();
    let matches=records.filter(e=>keyTitle(e.title)===keyTitle(result.selector));
    let selector=result.selector;
    let instructions=result.instructions||'';
    if(!matches.length) {
        // Prueba primero el título original. Solo si falla, trata una repetición del dictado como prefijo.
        const duplicate=target==='note'?/^(?:(?:la|mi|una)\s+)?(?:nota|lista)\s+/i:/^(?:(?:la|el|mi|una|un)\s+)?(?:actividad|evento|cita|reunion|reunión|recordatorio|tarea)\s+/i;
        for(let i=0;i<3;i++){
            const next=selector.replace(duplicate,'').replace(/^(?:de la|del|de)\s+/i,'').trim();
            if(next===selector||!next)break;
            selector=next;
            matches=records.filter(e=>keyTitle(e.title)===keyTitle(selector));
            if(matches.length)break;
        }
    }
    if(!matches.length&&op==='edit'){
        const found=splitStoredTitle(selector,records);
        if(found){matches=found.matches;instructions=found.instructions+(instructions?' y '+editTail(instructions):'');}
    }
    if(!matches.length&&target==='event') {
        const d=parseJKDate(selector);
        if(d.value) {
            const title=selector.slice(0,d.start).trim().replace(/\s+(?:del|de|para)$/i,'');
            if(title)matches=records.filter(e=>keyTitle(e.title)===keyTitle(title)&&e.date===d.value);
        }
    }
    if(!matches.length) {
        const similar=records.filter(e=>keyTitle(e.title).includes(keyTitle(selector))).slice(0,4);
        return {text:'No encontré un título exacto que coincida. '+(similar.length?'Encontré: '+similar.map(e=>recordLabel(e,target)).join('; ')+'. Indica el título exacto.':'Consulta tus '+(target==='note'?'notas':'actividades')+' y dime el título exacto.')+' No modifiqué nada.'};
    }
    if(matches.length>1)return {text:'Encontré varios registros con ese título: '+matches.slice(0,5).map(e=>recordLabel(e,target)).join('; ')+'. '+(target==='event'?'Indica el título seguido de la fecha; si coinciden ambos datos, usa Agenda.':'Elige el registro directamente en Notas.')+' No modifiqué nada.'};
    const row=matches[0];
    if(target==='event'&&!safeEvent(row))return {text:'Esta actividad está vinculada a otro módulo o a una serie. Modifícala desde Agenda o Universidad para conservar sus relaciones.'};
    if(target==='event'&&op==='complete'&&row.status==='completed')return {text:'La actividad '+recordLabel(row,target)+' ya está completada.'};
    if(target==='event'&&op==='reopen'&&row.status!=='completed')return {text:'La actividad '+recordLabel(row,target)+' ya está pendiente.'};
    const fields=target==='event'?{title:row.title,date:row.date,time:row.time||'',endTime:row.endTime||'',description:row.description||'',allDay:!row.time}
       :{title:row.title,content:row.content||'',type:row.type||'text'};
    let draft={kind:'record',op,target,id:row.id,label:recordLabel(row,target),version:snapshot(row),fields,issues:[]};
    if(op==='edit'&&instructions){
        const proposal=applyJKRecordChanges(draft,editTail(instructions));
        draft=proposal.draft;
        const changed=Object.keys(fields).filter(k=>fields[k]!==draft.fields[k]);
        const details=changed.map(k=>k==='title'?'Título: «'+draft.fields.title+'»':k==='time'?'Hora: '+(draft.fields.time?spokenTime(draft.fields.time):'por confirmar'):k==='date'?'Fecha: '+dateLabel(draft.fields.date):k==='description'?'Descripción actualizada en el borrador':k==='content'?'Contenido actualizado en el borrador':k==='allDay'&&draft.fields.allDay?'Todo el día':'').filter(Boolean);
        return {draft,text:'Encontré '+draft.label+'. '+(details.length?'Te preparé estos cambios: '+details.join('; ')+'. ':'Revisa los cambios en la tarjeta. ')+(draft.issues.length?draft.issues.join(' ')+' ':'')+'Todavía no he modificado nada. Confirma en la tarjeta.'};
    }
    return {draft,text:'Encontré '+draft.label+'. '+(op==='edit'?'Te dejo la tarjeta para que cambies lo que necesites.':'¿Es este el registro que quieres '+({delete:'eliminar',complete:'completar',reopen:'reabrir'}[op])+'?')+' Confirma en la tarjeta cuando estés listo.'};
}


// Prepara una edición compuesta a partir del título existente y valores
// expresos. La operación real sigue pasando por executeJKRecord y su
// verificación de instantánea, conflictos y consentimiento.
export async function prepareJKContextualEdit(text,{messages=[],agendaView=null,pending=null}={}){
    const scope=runtimeScope(text,{messages,agendaView,pending});
    if(pending||!scope.allowApp)return null;
    if(/\b(?:cre(?:a|ame|ar|es)|agreg(?:a|ame|ar|ues)|registr(?:a|ame|ar|es))\s+(?:me\s+)?(?:una?|nueva? )?\s*(?:nota|actividad|evento|cita|lista)\b/.test(normalized(text)))return null;
    const q=normalized(text);
    if(!/\b(?:cambi\w*|renombr\w*|se llame|(?:se )?pas(?:e|a|ara|es|en) a llamar(?:se)?|edit\w*|modific\w*|muev\w*|pas(?:a|ame|alo|ala|es)\b|reprogram\w*|traslad\w*|pospon\w*)\b/.test(q))return null;
    if(/\b(?:academica|academico|compartid[ao]|nuestro espacio|carta|recuerdo especial|fecha especial|deseo|curso|ciclo)\b/.test(q))return null;
    const kind=/\b(?:nota|lista|apunte)\b/.test(q)?'note':/\b(?:actividad|evento|cita|reunion|recordatorio|tarea)\b/.test(q)?'event':scope.recordScope;
    if(!kind)return null;
    const rows=kind==='event'?await visibleEvents():await getNotes();
    const viewRows=kind==='event'&&agendaView&&validDate(agendaView.start)&&validDate(agendaView.end)
        ?rows.filter(e=>e.date>=agendaView.start&&e.date<=agendaView.end&&(!agendaView.pendingOnly||e.status!=='completed')).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||'')).slice(0,8):[];
    const found=resolveContextualEdit(text,{target:kind,rows,scope:scope.recordScope,viewRows});
    if(!found)return null;
    if(found.error)return {text:found.error+' No hice cambios.'};
    const {row,changes}=found;
    if(kind==='event'&&!safeEvent(row))return {text:'Esta actividad pertenece a otro módulo o una serie. Modifícala desde Agenda o Universidad para conservar sus relaciones.'};
    const fields=kind==='event'?{title:row.title,date:row.date,time:row.time||'',endTime:row.endTime||'',description:row.description||'',allDay:!row.time}:{title:row.title,content:row.content||'',type:row.type||'text'};
    const draft={kind:'record',op:'edit',target:kind,id:row.id,label:recordLabel(row,kind),version:snapshot(row),fields:{...fields,...changes},issues:[]};
    const summaries=[];
    if(changes.title!==undefined)summaries.push('llamarla «'+changes.title+'»');
    if(changes.date!==undefined)summaries.push('cambiarla al '+dateLabel(changes.date));
    if(changes.time!==undefined)summaries.push('moverla a las '+spokenTime(changes.time));
    return {draft,text:'Encontré '+draft.label+'. Voy a '+joinSpoken(summaries)+'. Revisa la tarjeta y confirma; todavía no he cambiado nada.'};
}

async function executeJKRecord(draft,acceptedConflicts) {
    const {target,op,id,fields}=draft;
    if(!['note','event'].includes(target)||!['edit','delete','complete','reopen'].includes(op)||!Number.isSafeInteger(Number(id))||Number(id)<=0)throw new Error('Operación no válida.');
    const get=target==='event'?getEventById:getNoteById;
    const current=await get(id);
    if(!current||snapshot(current)!==draft.version||(target==='event'&&!safeEvent(current))) {
        const err=new Error('El registro cambió o ya no existe. Vuelve a solicitar la operación.');
        err.uncertain=true;throw err;
    }
    let changes;
    if(op==='edit') {
        const title=String(fields.title??'').trim();
        if(!title||title.length>100)throw new Error('Escribe un título válido.');
        if(target==='note') {
            changes={title};
            if(fields.category!==undefined){if(!NOTE_CATEGORIES.includes(fields.category))throw new Error('Categoría inválida.');changes.category=fields.category;}
            if(current.type!=='checklist') {
                const content=String(fields.content??'').trim();
                if(!content||content.length>2000)throw new Error('Escribe un contenido de 1 a 2000 caracteres.');
                changes.content=content;
            }
        } else {
            if(!validDate(fields.date))throw new Error('Selecciona una fecha válida.');
            const time=fields.allDay?'':fields.time,endTime=fields.allDay?'':fields.endTime;
            if(time&&!validTime(time)||!fields.allDay&&!time||endTime&&(!validTime(endTime)||endTime<=time))throw new Error('Revisa las horas.');
            changes={title,date:fields.date,time,endTime,description:limit(fields.description,1000),allDay:!time};
            if(fields.category!==undefined){if(!EVENT_CATEGORIES.includes(fields.category))throw new Error('Categoría inválida.');changes.category=fields.category;}
            const conflicts=await getJKConflicts(draft);
            if(conflicts.length&&acceptedConflicts!==conflictSignature(conflicts))throw new Error('Hay actividades coincidentes. Revisa el aviso.');
            if(snapshot(await get(id))!==draft.version) {
                const err=new Error('El registro cambió. Solicita la edición nuevamente.');err.uncertain=true;throw err;
            }
        }
    }
    if(target==='note'&&op!=='edit'&&op!=='delete')throw new Error('Operación no admitida para notas.');
    let saved;
    try {
        if(op==='delete')await (target==='event'?deleteEvent(id,'single'):deleteNote(id));
        else if(op==='edit')await (target==='event'?updateEvent(id,changes,'single'):updateNote(id,changes));
        else if(op==='complete')await completeEvent(id);
        else await reopenEvent(id);
        saved=await get(id);
        if(op==='delete'?!!saved:!saved)throw new Error('No se pudo verificar el resultado.');
        if(op==='edit'&&Object.keys(changes).some(k=>saved[k]!==changes[k]))throw new Error('No se pudo verificar la edición.');
        if(op==='complete'&&saved.status!=='completed'||op==='reopen'&&saved.status!=='pending')throw new Error('No se pudo verificar el estado.');
    } catch(cause) {
        const error=new Error('No pude verificar el resultado. Revisa el registro en su módulo antes de volver a intentar.',{cause});error.uncertain=true;throw error;
    }
    const verb={delete:'Eliminé',edit:'Actualicé',complete:'Marqué como completada',reopen:'Marqué como pendiente'}[op];
    if(op==='edit'&&target==='event'){
        // Lee nuevamente el registro persistido y describe sus valores reales.
        return 'Listo, actualicé y comprobé la actividad en tu agenda: '+recordLabel(saved,'event')+'.';
    }
    return verb+' '+(target==='note'?'la nota':'la actividad')+' «'+limit(saved?.title||current.title,100)+'».';
}

export async function processJKAction(text,pending,assistantName='',personality='cercano',understood=undefined) {
    const command=commandText(text,assistantName);
    if(understood===undefined)understood=interpretJKIntent(text,assistantName);
    if(understood?.clarification)return {text:understood.clarification};
    if(understood?.negative)return {text:'De acuerdo. No haré ese cambio.'};
    if(understood?.help)return null;
    // La cancelación del borrador se resuelve antes de interpretar nuevas órdenes.
    if(pending) {
        const revised=reviseJKDraft(pending,command);
        if(revised?.cancelled)return {text:'Cancelé el borrador. No guardé ningún cambio.',draft:null};
        if(revised?.confirmation)return {text:'Revisa la tarjeta y pulsa el botón de confirmación para autorizar la operación.'};
        const found=inferJKAction(text,new Date(),assistantName);
        if(revised?.draft&&(!found||found.kind==='message'))return {text:'Listo, actualicé el borrador. Aún no guardé los cambios. '+(revised.draft.issues||[]).join(' ')+' '+missingDraftQuestion(revised.draft),draft:revised.draft};
    }
    // El nombre y hora de una actividad son datos de agenda, no una orden académica.
    const recordResult=inferJKAction(text,new Date(),assistantName);
    if(recordResult?.kind==='mutation'&&!/^(?:academica|academico|de universidad|de la universidad)\b/.test(normalized(recordResult.selector))){
        if(pending)return {text:'Ya hay un borrador pendiente. Confírmalo o cancélalo antes de preparar otra operación.'};
        return prepareJKRecord(recordResult);
    }
    if(!pending){
        const quick=quickJKConversation(text,assistantName);
        if(quick)return {text:quick};
        const local=explicitLocalQuery(text,assistantName);
        if(local?.kind==='message')return {text:local.text};
        if(local?.kind==='cycle')return processJKUniversity({kind:'cycle'},null,personality);
        if(local?.kind==='notes')return {text:await readJKNotes(local.search,local.details,personality,local.countOnly)};
        if(local?.kind==='agendaRequest'&&(!recordResult||recordResult.kind==='message'||recordResult.kind==='agenda')){
            const now=new Date();
            const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
            const parsed=local.onlyToday?{kind:'agenda',start:today,end:today,label:'hoy',pendingOnly:local.pendingOnly}:
                recordResult?.kind==='agenda'?recordResult:inferJKAction(local.command,now,assistantName);
            if(parsed?.kind==='agenda'){
                const query={...parsed,countOnly:local.countOnly};
                if(query.label.includes('semana del '))query.label='la semana que empieza el '+dateLabel(query.start);
                else if(validDate(query.label))query.label=dateLabel(query.label);
                return {text:await readJKAgenda(query,personality),...(local.countOnly?{}:{agendaView:{start:query.start,end:query.end,label:query.label,pendingOnly:query.pendingOnly}})};
            }
        }
        if(/\b(?:como te llamas|como es tu nombre|cual es tu nombre|como me llamo|cual es mi nombre|quien eres|dime tu nombre|dime mi nombre|cual es mi color favorito|que color tienes configurado)\b/.test(normalized(text))){
            const [state,profile]=await Promise.all([getJKState(),getJKProfileContext()]);
            const known=answerJKKnownQuestion(text,state,profile);
            if(known)return {text:known};
        }
    }
    if(!pending&&understood?.record&&!/\b(?:academica|academico|universidad|compartid[ao])\b/.test(normalized(text)))return prepareJKRecord(understood.record);
    const special=inferJKSpecial(text,assistantName);
    if(special)return processJKSpecial(special,pending,personality);
    const university=inferJKUniversity(text,assistantName);
    if(university)return processJKUniversity(university,pending,personality);
    const result=inferJKAction(text,new Date(),assistantName);
    if(!pending&&(!result||result.kind==='message')&&understood?.command&&normalized(understood.command)!==normalized(command)){
        const routed=await processJKAction(understood.command,null,assistantName,personality,null);
        if(routed)return routed;
    }
    if(!result)return (isJKAppRequest(text,assistantName)||likelyAppOrder(text,assistantName))?{text:'No identifiqué con seguridad la operación que me pides en The Time. Dime qué registro o pantalla necesitas y qué quieres cambiar. No he hecho ningún cambio.'}:null;
    if(result.kind==='message')return {text:result.text};
    if(result.kind==='eventDetail')return {text:await readJKEventDetail(result.selector,personality)};
    if(result.kind==='agenda') {
        const query={...result};
        if(query.label.includes('semana del '))query.label='la semana que empieza el '+dateLabel(query.start);
        else if(validDate(query.label))query.label=dateLabel(query.label);
        return {text:await readJKAgenda(query,personality),agendaView:{start:query.start,end:query.end,label:query.label,pendingOnly:query.pendingOnly}};
    }
    if(result.kind==='notes')return {text:await readJKNotes(result.search,result.details,personality)};
    if(pending)return {text:'Ya hay un borrador pendiente. Confírmalo o cancélalo antes de preparar otra operación.'};
    if(result.kind==='mutation')return prepareJKRecord(result);
    const d=result.draft;
    let details=naturalJK('Te preparé '+(d.kind==='event'?'la actividad':d.type==='checklist'?'la lista':'la nota')+'. Revisa los datos.',personality,1);
    if(d.kind==='event') {
        if(d.date) details+=' Fecha: '+dateLabel(d.date)+'.';
        else details+=' Falta elegir la fecha.';
        if(d.time&&!d.allDay)details+=' Hora: '+spokenTime(d.time)+'.';
        if(!d.time&&!d.allDay) details+=' Indica la hora completa o selecciona Todo el día.';
        if(d.issues.length) details+=' '+d.issues.join(' ');
    }
    if(!d.title)details+=' Falta el título.';
    if(d.kind==='note'&&!d.content)details+=' Falta el contenido.';
    return {text:details+' '+missingDraftQuestion(d)+' Solo lo guardaré cuando confirmes.',draft:d};
}

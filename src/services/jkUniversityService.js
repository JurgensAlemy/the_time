import { db } from './database';
import { getProfile } from './profileService';
import { createAcademicTask, getAcademicTaskById } from './academicTaskService';
import { commandText, normalized, localDate, addDays, validDate, validTime, parseJKDate, parseJKTime, REMINDERS } from './jkActionParser';
import { naturalJK, readableDate, readableTime, joinSpoken } from './jkResponseStyle';

const TYPES={task:'tarea',assignment:'trabajo',project:'proyecto',exam:'examen'};
const safe=(v,max=100)=>String(v??'').trim().slice(0,max);
const key=v=>normalized(v).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const numericId=v=>Number.isSafeInteger(Number(v))&&Number(v)>0;
const activeCycle=async()=>{
    const profile=await getProfile();
    if(!profile?.studiesEnabled)return {error:'El módulo de estudios está desactivado. Puedes activarlo en Ajustes.'};
    const cycles=(await db.cycles.toArray()).filter(c=>c.active===true&&!c.archivedAt);
    if(cycles.length!==1)return {error:cycles.length?'Hay más de un ciclo activo. Revisa Universidad antes de continuar.':'Todavía no tienes un ciclo académico activo. Selecciona uno en Universidad.'};
    return {cycle:cycles[0]};
};
const courseRows=async cycle=>(await db.courses.toArray()).filter(c=>Number(c.cycleId)===Number(cycle.id));
const scheduleRows=async cycle=>(await db.schedules.toArray()).filter(s=>Number(s.cycleId)===Number(cycle.id));
const taskRows=async cycle=>(await db.academicTasks.toArray()).filter(t=>Number(t.cycleId)===Number(cycle.id));

function range(command,now) {
    const q=normalized(command),d=parseJKDate(command,now);
    if(d.issue)return {error:d.issue};
    if(/\b(?:esta|proxima|siguiente) semana\b/.test(q)) {
        const monday=addDays(now,-((now.getDay()+6)%7)+(/\b(?:proxima|siguiente) semana\b/.test(q)?7:0));
        return {start:localDate(monday),end:localDate(addDays(monday,6)),label:'la semana que empieza el '+readableDate(localDate(monday))};
    }
    if(d.value)return {start:d.value,end:d.value,label:d.value===localDate(now)?'hoy':d.value===localDate(addDays(now,1))?'mañana':readableDate(d.value)};
    return null;
}

export function inferJKUniversity(input,assistantName='',now=new Date()) {
    const text=commandText(input,assistantName),q=normalized(text);
    if(!q||/^(?:recuerda que|recuerda\s*:|acuerdate de que|como (?:puedo|se puede|funciona)|explicame como|que es|que significa)/.test(q))return null;
    // "Crea una tarea" sin indicación de estudios sigue siendo una actividad normal de agenda.
    const create=/^(?:cre(?:a(?:me|r)?|es)|agreg(?:a(?:me|r)?|ues)|guard(?:a(?:me|r)?|es)|registr(?:a(?:me|r)?|es)|anot(?:a(?:me|r)?|es)|agend(?:a(?:me|r)?|es)|program(?:a(?:me|r)?|es)|pon(?:me)?)\s+(?:un(?:a|o)?\s+)?(tarea|examen|trabajo|proyecto|actividad academica)\b\s*/.exec(q);
    if(create && (create[1]==='examen'||create[1]==='actividad academica'||/\b(?:academi(?:ca|co)|universidad|del curso|de(?:l)? curso|para el curso)\b/.test(q)||/^(?:tarea|trabajo|proyecto)$/.test(create[1])&&/\bde\s+.+?\s+(?:titulad[ao]|con titulo|que se llame)\b/.test(q))) {
        const type={tarea:'task',examen:'exam',trabajo:'assignment',proyecto:'project','actividad academica':'task'}[create[1]];
        return {kind:'academicCreate',type,body:text.slice(create[0].length),command:text};
    }
    const read=/^(?:en que\b|en cual\b|me dices\b|me dirias\b|cuentame\b|como va\b|que\b|cual(?:es)?\b|quien\b|cuantas?\b|cuando\b|a que hora\b|dime\b|digas\b|decir(?:me)?\b|muestr(?:a(?:me|r)?|es)\b|consulta(?:me|r)?\b|revisa(?:me|r)?\b|ver\b|saber\b|ensen(?:a(?:me|r)?|es)\b|tengo\b|mis\b|mi\b|horario\b|clases\b|cursos\b|examenes\b|tareas academicas\b|pendientes academicos\b)/.test(q);
    if(read&&/\b(?:profesor|profesora|docente|maestro)\b/.test(q)) {
        const match=/\b(?:de(?:l)?|para)\s+(?:(?:el\s+)?curso\s+(?:de\s+)?)?(.+)$/.exec(q);
        return {kind:'teacher',search:match?text.slice(text.length-match[1].length).trim():''};
    }
    if(read&&/\b(?:clases?|horario(?:s)?(?: de clase(?:s)?)?)\b/.test(q)&&!/\b(?:horario de trabajo|horario laboral|horario de atencion)\b/.test(q))return {kind:'classes',range:range(text,now),weekly:/\b(?:semanal|habitual|toda la semana)\b/.test(q)||(/^horario(?: de clases)?$/.test(q)||/\bmi horario\b/.test(q))&&!range(text,now)};
    if((read||/\b(?:en que ciclo|en cual ciclo|cual es mi ciclo|que ciclo (?:tengo|llevo|curso)|cual es el ciclo que (?:estoy cursando|curso))\b/.test(q))&&/\b(?:ciclo academico|ciclo activo|ciclo actual|mi ciclo|en que ciclo|en cual ciclo|que ciclo (?:estoy|tengo|llevo|curso)|cual es el ciclo que (?:estoy cursando|curso))\b/.test(q))return {kind:'cycle'};
    if(read&&/\b(?:cursos|materias|asignaturas)\b/.test(q)&&!/\b(?:examenes|tareas|trabajos|proyectos|entregas)\b/.test(q))return {kind:'courses'};
    if(read&&(/\b(?:examenes|examen|entregas academicas|tareas academicas|tareas de (?:la )?universidad|pendientes academicos|actividades academicas|trabajos academicos|proyectos academicos)\b/.test(q)||/\b(?:tareas|trabajos|proyectos|entregas|pendientes)\b.*\b(?:universidad|curso|academico|academica)\b/.test(q))) {
        return {kind:'academicTasks',range:range(text,now),pendingOnly:! /\b(?:completad[ao]s?|todas|todos)\b/.test(q),completedOnly:/\bcompletad[ao]s?\b/.test(q),type:/\bexamen(?:es)?\b/.test(q)?'exam':/\btareas?\b/.test(q)?'task':/\btrabajos?\b/.test(q)?'assignment':/\bproyectos?\b/.test(q)?'project':''};
    }
    // No producir afirmaciones falsas sobre acciones de otros módulos académicos.
    if(/^(?:crea|agrega|guarda|registra|edita|modifica|cambia|elimina|borra|completa|reabre|activa|desactiva)/.test(q)&&/\b(?:curso|ciclo|horario|clase|examen|tarea academica|actividad academica|proyecto academico)\b/.test(q))return {kind:'unsupportedAcademic'};
    if(/\b(?:mi ciclo|mis cursos|mis clases|mi horario(?: semanal| de clases)?|mis examenes|mi profesor|mi docente|mis estudios|mis tareas academicas|en que ciclo|en cual ciclo|ciclo activo|mi universidad)\b/.test(q))return {kind:'academicClarify'};
    return null;
}

async function prepareAcademic(result,cycle,courses,personality) {
    if(!courses.length)return {text:'Primero necesitas agregar un curso en tu ciclo activo. Cuando lo tengas, podré preparar la actividad académica.'};
    const text=result.body, q=normalized(text);
    const found=courses.filter(c=>{
        const name=normalized(c.name).trim();
        if(!name)return false;
        const at=q.indexOf(name);
        if(at<0)return false;
        // Exige una indicación de curso, no una palabra encontrada en el título arbitrariamente.
        return /(?:^|\s)(?:de(?:l)?|para|curso|en)(?:\s+(?:el\s+)?curso(?:\s+de)?)?\s*$/.test(q.slice(0,at)) && (at+name.length===q.length||/[\s,.;:]/.test(q[at+name.length]));
    });
    const course=found.length===1?found[0]:null;
    const d=parseJKDate(text),t=parseJKTime(text);
    const named=/\b(?:titulad[ao]|con (?:el )?titulo|que (?:se llame|tenga (?:de|como) titulo)|llamad[ao])\s*[:\"«]?\s+/.exec(q);
    let title='';
    if(named) {
        const after=text.slice(named.index+named[0].length);
        const dd=parseJKDate(after),tt=parseJKTime(after);
        title=after.slice(0,Math.min(...[dd.start,tt.start].filter(i=>i>=0),after.length)).replace(/\s+(?:para\s+el|para\s+la|para|el|a las?)\s*$/i,'').replace(/[\s,."»]+$/,'').trim();
    }
    const issues=[d.issue,t.issue].filter(Boolean);
    if(!d.value&&!d.issue)issues.push('Selecciona la fecha de entrega.');
    if(!course)issues.push('Selecciona el curso en la tarjeta.');
    const draft={kind:'academic',cycleId:cycle.id,cycleName:safe(cycle.name),courses:courses.map(c=>({id:c.id,name:safe(c.name,150)})),courseId:course?.id??'',type:result.type,title:safe(title,150),date:d.value,time:t.value,description:'',reminderEnabled:false,reminderMinutes:0,issues};
    return {draft,text:naturalJK('Te preparé '+(result.type==='exam'?'un examen':'una actividad académica')+(course?' para '+course.name:'')+'. '+(!title?'Completa el título. ':'')+(issues.length?issues.join(' ')+' ':'')+'Revisa la tarjeta y confirma para guardarla en Universidad y Agenda.',personality,1)};
}

export async function processJKUniversity(result,pending,personality='cercano',now=new Date()) {
    if(result.kind==='academicCreate'&&pending)return {text:'Ya tienes una operación pendiente. Confírmala o cancélala antes de preparar otra.'};
    const ctx=await activeCycle();
    if(ctx.error)return {text:ctx.error};
    if(result.kind==='unsupportedAcademic')return {text:'Por ahora puedo consultar Universidad y crear actividades académicas. Los cambios de cursos, ciclos y horarios todavía se hacen en su módulo.'};
    if(result.kind==='academicClarify')return {text:'Quiero asegurarme de consultar lo correcto. ¿Quieres saber qué ciclo tienes activo, tus cursos, tus clases o tus pendientes académicos?'};
    const cycle=ctx.cycle;
    if(result.kind==='cycle')return {text:naturalJK('Tu ciclo activo es '+safe(cycle.name,150)+'. Empieza el '+readableDate(cycle.startDate)+' y termina el '+readableDate(cycle.endDate)+'.',personality)};
    const courses=await courseRows(cycle),byId=new Map(courses.map(c=>[Number(c.id),c]));
    if(result.kind==='academicCreate')return prepareAcademic(result,cycle,courses,personality);
    if(result.kind==='courses')return {text:naturalJK(courses.length?'En '+cycle.name+' tienes '+courses.length+' '+(courses.length===1?'curso':'cursos')+': '+joinSpoken(courses.slice(0,10).map(c=>safe(c.name,100)))+'.'+(courses.length>10?' Te mostré los primeros diez.':''):'Aún no hay cursos guardados en tu ciclo activo.',personality)};
    if(result.kind==='teacher'){
        const search=key(result.search);
        const found=search?courses.filter(c=>key(c.name)===search):[];
        if(found.length!==1)return {text:!search?'¿De qué curso quieres saber el profesor?':'No pude identificar un único curso llamado «'+safe(result.search)+'». Dime el nombre tal como aparece en Universidad.'};
        const c=found[0];return {text:naturalJK(c.teacher?'El docente que tienes registrado para '+safe(c.name)+' es '+safe(c.teacher,100)+'.':'No tienes un docente guardado para '+safe(c.name)+'.',personality,2)};
    }
    if(result.kind==='classes') {
        const r=result.range;
        if(r?.error)return {text:r.error};
        const schedules=(await scheduleRows(cycle)).filter(s=>byId.has(Number(s.courseId))&&validTime(s.startTime)&&validTime(s.endTime));
        const dayNames=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
        const classLine=s=>safe(byId.get(Number(s.courseId))?.name||s.course,100)+' de '+readableTime(s.startTime)+' a '+readableTime(s.endTime)+(s.room?' en '+safe(s.room,60):'');
        if(result.weekly) {
            const lines=[1,2,3,4,5,6,0].flatMap(day=>schedules.filter(s=>Number(s.day)===day).sort((a,b)=>a.startTime.localeCompare(b.startTime)).map(s=>dayNames[day]+': '+classLine(s)+'.'));
            return {text:naturalJK(lines.length?'Este es tu horario habitual del ciclo '+safe(cycle.name)+':\n'+lines.slice(0,10).join('\n')+(lines.length>10?'\nTe mostré las primeras diez clases.':''):'Todavía no tienes clases registradas en el horario de este ciclo.',personality)};
        }
        const start=r?.start||localDate(now),end=r?.end||start,label=r?.label||'hoy';
        if(!validDate(cycle.startDate)||!validDate(cycle.endDate))return {text:'No puedo comprobar las fechas de tu ciclo. Revísalas en Universidad.'};
        const lines=[];
        for(let i=0;i<7;i++){
            const date=localDate(addDays(new Date(start+'T12:00:00'),i));
            if(date>end)break;
            if(date<cycle.startDate||date>cycle.endDate)continue;
            const day=new Date(date+'T12:00:00').getDay();
            for(const s of schedules.filter(s=>Number(s.day)===day).sort((a,b)=>a.startTime.localeCompare(b.startTime)))lines.push((start!==end?dayNames[day]+': ':'')+classLine(s)+'.');
        }
        if(end<cycle.startDate||start>cycle.endDate)return {text:'Para '+label+' no hay clases de tu ciclo activo, porque esa fecha está fuera de su periodo registrado.'};
        return {text:naturalJK(lines.length?'Para '+label+' tienes '+lines.length+' '+(lines.length===1?'clase':'clases')+':\n'+lines.slice(0,10).join('\n')+(lines.length>10?'\nTe mostré las primeras diez.':''):'No tienes clases guardadas para '+label+'.',personality,1)};
    }
    if(result.kind==='academicTasks') {
        const r=result.range;if(r?.error)return {text:r.error};
        const tasks=(await taskRows(cycle)).filter(t=>byId.has(Number(t.courseId))&&(!result.type||t.type===result.type)&&(!result.pendingOnly||t.status!=='completed')&&(!result.completedOnly||t.status==='completed')&&(!r||t.dueDate>=r.start&&t.dueDate<=r.end)).sort((a,b)=>String(a.dueDate).localeCompare(String(b.dueDate))||String(a.dueTime||'').localeCompare(String(b.dueTime||'')));
        const label=(result.completedOnly?'completadas':result.pendingOnly?'pendientes':'registradas')+(r?' para '+r.label:'');
        const lines=tasks.slice(0,8).map(t=>safe(t.title,150)+' ('+safe(byId.get(Number(t.courseId)).name)+'), entrega el '+readableDate(t.dueDate)+(t.dueTime?' a las '+readableTime(t.dueTime):'')+'.');
        return {text:naturalJK(tasks.length?'En Universidad tienes '+tasks.length+' '+(tasks.length===1?'actividad':'actividades')+' '+(tasks.length===1?label.replace(/adas\b/,'ada').replace(/entes\b/,'ente'):label)+':\n'+lines.join('\n')+(tasks.length>8?'\nTe mostré las primeras ocho.':''):'No encontré actividades académicas '+label+'.',personality,2)};
    }
    return {text:'No pude entender la consulta académica.'};
}

export async function executeJKAcademic(draft) {
    const ctx=await activeCycle();
    if(ctx.error)throw new Error(ctx.error);
    if(Number(draft.cycleId)!==Number(ctx.cycle.id)) {
        const e=new Error('El ciclo activo cambió. Vuelve a preparar la actividad.');e.uncertain=true;throw e;
    }
    const courses=await courseRows(ctx.cycle);
    const course=courses.find(c=>Number(c.id)===Number(draft.courseId));
    if(!numericId(draft.courseId)||!course)throw new Error('Selecciona un curso válido del ciclo activo.');
    const title=String(draft.title??'').trim();
    if(!title||title.length>150)throw new Error('Escribe un título de hasta 150 caracteres.');
    if(!Object.hasOwn(TYPES,draft.type)||!validDate(draft.date)||draft.time&&!validTime(draft.time))throw new Error('Comprueba el tipo, fecha y hora de entrega.');
    const minutes=Number(draft.reminderMinutes);
    if(draft.reminderEnabled&&(!REMINDERS.includes(minutes)||new Date(draft.date+'T'+(draft.time||'09:00')+':00').getTime()-minutes*60000<=Date.now()))throw new Error('Elige un recordatorio válido y futuro.');
    const data={title,description:safe(draft.description,1000),cycleId:Number(ctx.cycle.id),courseId:Number(course.id),type:draft.type,dueDate:draft.date,dueTime:draft.time||'',location:'',priority:'normal',reminders:draft.reminderEnabled?[minutes]:[]};
    let saved,linked;
    try{
        const id=await createAcademicTask(data);
        saved=await getAcademicTaskById(id);
        linked=saved?.eventId?await db.events.get(Number(saved.eventId)):null;
        if(!saved||!linked||linked.source!=='academicTask'||Number(linked.academicTaskId)!==Number(saved.id))throw new Error('No se pudo verificar el registro vinculado.');
    }catch(cause){
        const e=new Error('No pude verificar si se guardó la actividad académica. Revisa Universidad y Agenda antes de volver a intentarlo.',{cause});e.uncertain=true;throw e;
    }
    return 'Listo, guardé «'+saved.title+'» en '+course.name+' y comprobé que aparece en tu agenda.'+(data.reminders.length?' Revisa el estado del aviso en Universidad; todavía no he comprobado si Android lo programó.':'');
}

// Horario real del ciclo activo para detectar coincidencias con actividades personales.
export async function getJKClassesOnDate(date) {
    if(!validDate(date))return [];
    const ctx=await activeCycle();
    if(ctx.error||!validDate(ctx.cycle.startDate)||!validDate(ctx.cycle.endDate)||date<ctx.cycle.startDate||date>ctx.cycle.endDate)return [];
    const day=new Date(date+'T12:00:00').getDay();
    const courses=await courseRows(ctx.cycle),names=new Map(courses.map(c=>[Number(c.id),c.name]));
    return (await scheduleRows(ctx.cycle)).filter(s=>Number(s.day)===day&&names.has(Number(s.courseId))&&validTime(s.startTime)&&validTime(s.endTime))
        .map(s=>({id:'class:'+s.id,title:'Clase: '+names.get(Number(s.courseId)),time:s.startTime,endTime:s.endTime,updatedAt:s.updatedAt||''}));
}

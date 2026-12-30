import {db} from './database';
import {getProfile} from './profileService';
import {getNotes} from './noteService';
import {getEvents} from './eventService';
import * as moments from './momentService';
import * as wishes from './wishService';
import * as dates from './specialDateService';
import * as letters from './letterService';
import * as university from './universityService';
import * as academics from './academicTaskService';
import * as schedules from './scheduleService';
import {getAccountSession} from './authService';
import {getCoupleStatus} from './coupleService';
import {isNetworkConnected} from './networkService';
import {getCachedSharedMoments,saveSharedCoupleState} from './sharedSpaceCacheService';
import {getSharedMoments,syncSharedMomentOperations} from './sharedSpaceService';
import {getOfflineMomentOperations,queueOfflineMoment} from './sharedMomentOperationsService';
import {getLocalSharedPlanState,queueSharedPlanChange,syncSharedPlanOperations} from './sharedPlanOperationsService';
import {getSharedPlans} from './sharedPlanService';
import {getLocalSharedLetters,saveSharedLetterDraft,queueSharedLetter,syncSharedLetters,discardSharedLetter} from './sharedLetterCacheService';
import {getSharedLetters} from './sharedLetterService';
import {generateJKToolPlan} from './jkEngineService';
import {parseJKDate,parseJKTime,validDate,validTime} from './jkActionParser';
import {resources,names,display,norm,candidates,operationOptions,grammarFor,makePlanRequest,validatePlan,explicitFieldPlan,fieldValues,renameParts,intentFor} from './jkAgentCatalog';
const has=(obj,key)=>Object.hasOwn(obj,key);
const kindOf=k=>k==='sharedWish'?'wish':'special_date';
const shared=k=>k.startsWith('shared');
const study=k=>['cycle','course','schedule','academic'].includes(k);
const special=k=>['moment','wish','specialDate','letter'].includes(k)||shared(k);
const letter=k=>['letter','sharedLetter'].includes(k);
const dateKeys=['date','targetDate','openDate','startDate','endDate','dueDate'];
const timeKeys=['time','endTime','startTime','dueTime'];
const uncertain=message=>Object.assign(new Error(message),{uncertain:true});
const message=(text,k)=>({text,...(letter(k)?{privateInput:true,privateInputLabel:'Solicitud de carta (contenido privado).'}:{})});
const keyOf=k=>['cycle','course'].includes(k)?'name':'title';
const titleOf=(row,k)=>String(row?.[keyOf(k)]||row?.course||'Sin título');
const safeEvent=e=>!e.archivedAt&&!e.seriesId&&e.source!=='academicTask'&&!e.academicTaskId&&(!e.source||['manual','personal'].includes(e.source));
const snap=row=>JSON.stringify(row);
const recordVersion=(k,row)=>letter(k)?snap([row.id,row.updatedAt,row.status,row.title,row.openDate]):snap(row);
const opLabels={create:'Crear',edit:'Editar',delete:'Eliminar',complete:'Completar',reopen:'Reabrir',activate:'Activar',send:'Enviar'};
const local={
 moment:{get:moments.getMoments,create:moments.createMoment,edit:moments.updateMoment,delete:moments.deleteMoment,table:'moments'},
 wish:{get:wishes.getWishes,create:wishes.createWish,edit:wishes.updateWish,delete:wishes.deleteWish,complete:wishes.completeWish,reopen:wishes.reopenWish,table:'wishes'},
 specialDate:{get:dates.getSpecialDates,create:dates.createSpecialDate,edit:dates.updateSpecialDate,delete:dates.deleteSpecialDate,table:'specialDates'},
 letter:{get:letters.getLetters,create:letters.createLetter,edit:letters.updateLetter,delete:letters.deleteLetter,table:'letters'},
 cycle:{get:university.getCycles,create:university.createCycle,edit:university.updateCycle,activate:university.activateCycle,table:'cycles'},
 course:{get:university.getCoursesByCycle,create:university.createCourse,edit:university.updateCourse,table:'courses'},
 schedule:{get:university.getSchedulesByCycle,create:schedules.createSchedule,edit:schedules.updateSchedule,delete:schedules.deleteSchedule,table:'schedules'},
 academic:{get:academics.getAcademicTasksByCycle,create:academics.createAcademicTask,edit:academics.updateAcademicTask,delete:academics.deleteAcademicTask,complete:academics.completeAcademicTask,reopen:academics.reopenAcademicTask,table:'academicTasks'},
};
async function getContext(k,{refresh=true}={}){
 const profile=await getProfile();
 if(study(k)&&!profile.studiesEnabled)throw new Error('Mis estudios está desactivado. Actívalo en Ajustes.');
 if(special(k)&&(!profile.hasSpecialPerson||!profile.specialSectionEnabled))throw new Error('El apartado especial está desactivado.');
 const context={profile};
 if(study(k)&&k!=='cycle'){
    const rows=(await university.getCycles()).filter(c=>c.active===true);
    if(rows.length!==1)throw new Error('Selecciona un único ciclo activo en Universidad primero.');
    context.cycleId=rows[0].id;context.cycleName=rows[0].name;
    context.courses=await university.getCoursesByCycle(context.cycleId);
 }
 if(shared(k)){
    const session=await getAccountSession(),accountId=session?.user?.id;
    if(!accountId)throw new Error('Inicia sesión para usar Nuestro espacio.');
    const connected=await isNetworkConnected();
    if(connected){
      const status=await getCoupleStatus();
      await saveSharedCoupleState({accountId,status});
      if(!status?.linked)throw new Error('No tienes una vinculación activa.');
    }
    const spaces=(await db.sharedCouples.where('accountId').equals(accountId).toArray()).filter(s=>s.status==='active');
    if(spaces.length!==1)throw new Error('No hay una vinculación activa verificada. Abre Nuestro espacio.');
    Object.assign(context,{accountId,coupleId:spaces[0].coupleId,partnerName:spaces[0].partnerName,connected});
 }
 return context;
}
function scopeOf(c){return {accountId:c.accountId??null,coupleId:c.coupleId??null,cycleId:c.cycleId??null};}
function assertScope(d,c){if(snap(d.scope)!==snap(scopeOf(c)))throw uncertain('Cambió la cuenta, vinculación o ciclo activo. Prepara de nuevo la operación.');}
async function rowsFor(k,c){
 if(k==='note')return getNotes();
 if(k==='event')return (await getEvents()).filter(safeEvent);
 if(!shared(k))return local[k].get(c.cycleId);
 const sc={accountId:c.accountId,coupleId:c.coupleId};
 if(k==='sharedMoment'){
    const remote=c.connected?await getSharedMoments():null;
    const cached=await getCachedSharedMoments(sc);
    const ops=await getOfflineMomentOperations(sc);
    const map=new Map((remote??cached.moments).filter(x=>!x.deleted_at).map(x=>[x.id,x]));
    for(const o of ops){
        if(o.operation==='delete'){map.delete(o.entityId);continue;}
        if(o.status==='conflict')continue;
        const old=map.get(o.entityId);
        map.set(o.entityId,{...old,...o.payload,id:o.entityId,author_id:c.accountId,_pendingOperation:o.operation,_localRevision:o.revision||o.updatedAt});
    }
    return [...map.values()];
 }
 if(k==='sharedLetter'){
    // No recuperar ni divulgar contenido de cartas recibidas o selladas.
    const remote=c.connected?await getSharedLetters(sc):[];
    const rows=await getLocalSharedLetters(sc);
    const data=new Map(remote.map(r=>[r.id,{id:r.id,title:r.title||'Carta',status:r.opened_at?'opened':'sealed'}]));
    for(const r of rows)if(!data.has(r.remoteId))data.set(r.remoteId,{id:r.remoteId,title:r.draft?.title||r.snapshot?.title||'Carta',status:r.localState,updatedAt:r.updatedAt,author_id:r.localState==='draft'?c.accountId:r.snapshot?.author_id,...(r.localState==='draft'?{draft:r.draft}:{})});
    return [...data.values()];
 }
 const ctx={...sc,kind:kindOf(k)};
 const remote=c.connected?await getSharedPlans(ctx):null;
 return (await getLocalSharedPlanState(ctx,remote)).items.filter(r=>r._pendingOperation!=='delete');
}
function exact(rows,selector,k){
 if(!selector)return null;
 const found=rows.filter(r=>norm(titleOf(r,k))===norm(selector));
 if(found.length>1)throw new Error('Hay varios registros con ese nombre. Selecciónalo desde su módulo para no confundirlos.');
 if(!found.length)throw new Error('No encontré «'+selector+'». Consulta los registros o indica su nombre exacto.');
 return found[0];
}
const defaults=(k,c)=>({
 note:{title:'',content:'',type:'text',category:'personal'},
 event:{title:'',date:'',time:'',endTime:'',description:'',category:'personal',allDay:'false'},
 moment:{title:'',description:'',date:''},sharedMoment:{title:'',description:'',date:''},
 wish:{title:'',description:'',targetDate:'',category:'other'},sharedWish:{title:'',description:'',targetDate:'',category:'other'},
 specialDate:{title:'',description:'',date:'',category:'romantic',annual:'false'},sharedDate:{title:'',description:'',date:'',category:'romantic',annual:'false'},
 letter:{title:'',content:'',sender:c.profile.name||'',recipient:c.profile.specialPersonName||'',templateId:'romantic',openDate:''},
 sharedLetter:{title:'',content:'',sender:c.profile.name||'',recipient:c.partnerName||'',templateId:'romantic',openDate:''},
 cycle:{name:'',startDate:'',endDate:'',description:'',active:'false'},
 course:{name:'',teacher:'',credits:'',description:'',color:'#8b7cf6'},
 schedule:{course:'',day:'',startTime:'',endTime:'',room:'',modality:'presential',classType:'theory'},
 academic:{title:'',course:'',dueDate:'',dueTime:'',description:'',type:'task'}
}[k]);
function fieldsFromRow(k,row,c){
 const base=defaults(k,c);
 for(const field of Object.keys(base)){
    let v=row[field];
    if(field==='targetDate'&&shared(k))v=row.date;
    if(field==='course')v=c.courses?.find(x=>Number(x.id)===Number(row.courseId))?.name;
    if(field==='day'&&k==='schedule')v=['domingo','lunes','martes','miercoles','jueves','viernes','sabado'][Number(row.day)];
    if(k==='sharedLetter')v=row.draft?.[field];
    if(field==='allDay')v=!row.time;
    if(v!==null&&v!==undefined)base[field]=String(v);
 }
 return base;
}
// Solo convierte valores numéricos completos, no nombres o descripciones.
function spokenInteger(input){
 const q=norm(input);
 if(/^\d+$/.test(q))return Number(q);
 const units={cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20,veintiuno:21,veintiun:21,veintidos:22,veintitres:23,veinticuatro:24,veinticinco:25,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29};
 const tens={treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90};
 const hundreds={cien:100,ciento:100,doscientos:200,trescientos:300,cuatrocientos:400,quinientos:500,seiscientos:600,setecientos:700,ochocientos:800,novecientos:900};
 const tokens=q.split(' ');let total=0;
 if(tokens.length&&has(hundreds,tokens[0]))total+=hundreds[tokens.shift()];
 if(!tokens.length)return total;
 if(tokens.length===1&&has(units,tokens[0]))return total+units[tokens[0]];
 if(tokens.length===1&&has(tens,tokens[0]))return total+tens[tokens[0]];
 if(tokens.length===3&&has(tens,tokens[0])&&tokens[1]==='y'&&has(units,tokens[2])&&units[tokens[2]]>0&&units[tokens[2]]<10)return total+tens[tokens[0]]+units[tokens[2]];
 return null;
}
function mentionedRecord(rows,source,k){
 const q=' '+norm(source)+' ';
 const hits=[];
 for(const r of rows){
  const title=norm(titleOf(r,k));
  if(!title||title==='sin titulo')continue;
  const needle=' '+title+' ';let start=q.indexOf(needle);
  while(start>=0){hits.push({r,start,end:start+needle.length});start=q.indexOf(needle,start+1);}
 }
 // "Compras" no compite con "Compras de prueba" cuando es exactamente
 // la misma mención; una segunda mención independiente sí es ambigua.
 const outer=hits.filter(a=>!hits.some(b=>b!==a&&b.start<=a.start&&b.end>=a.end&&(b.end-b.start)>(a.end-a.start)));
 const found=[...new Map(outer.map(h=>[h.r.id,h.r])).values()];
 if(found.length>1)throw new Error('Hay varios registros que coinciden. Indica uno solo o selecciónalo en su pantalla.');
 return found[0]||null;
}
async function directRecordPlan(text,tools){
 if(tools.length!==1)return null;
 const [k,op]=tools[0].split('.');
 if(!['edit','delete','complete','reopen','activate'].includes(op))return null;
 const q=norm(text);
 if(/\b(?:todos|todas|cada uno|en masa)\b/.test(q))throw new Error('Selecciona un solo registro; no preparo cambios masivos.');
 const rename=op==='edit'?renameParts(text):null;
 // For an explicit rename, never resolve the previous record from the proposed new title.
 const fieldChange=op==='edit'&&!rename?/(?:\b(?:y\s+)?(?:con|cambia|pon|actualiza|modifica)\s+(?:el|la|su)?\s*(?:descripcion|contenido|categoria|fecha|hora|titulo|nombre)\b)/i.exec(text):null;
 const source=rename?.before||(fieldChange&&fieldChange.index>15?text.slice(0,fieldChange.index):text);
 const c=await getContext(k);
 const row=mentionedRecord(await rowsFor(k,c),source,k);
 if(!row)throw new Error('Dime el título exacto del registro que quieres modificar.');
 const args={selector:titleOf(row,k)};
 if(op!=='edit')return {tool:tools[0],args};
 if(rename){
   if(!rename.title)throw new Error('Dime el título nuevo que quieres usar.');
   args[keyOf(k)]=rename.title;
   if(rename.rest){
     const parsed=fieldValues(rename.rest,k);
     if(!parsed||!parsed.hits||parsed.unresolved.length||/\b(?:muev\w*|pas\w*|traslad\w*|nueva de)\b/.test(norm(rename.rest)))return null;
     Object.assign(args,parsed.args);
   }
   return {tool:tools[0],args};
 }
 // Clear field edits can be interpreted without the model; ambiguous edits
 // still get a validated plan and cannot manufacture an existing record ID.
 if(fieldChange&&fieldChange.index>15){
   const parsed=fieldValues(text.slice(fieldChange.index),k);
   if(parsed&&parsed.hits&&!parsed.unresolved.length&&Object.keys(parsed.args).length)return {tool:tools[0],args:{...args,...parsed.args}};
 }
 return null;
}
function normalizeFields(k,args,source){
 const out={};
 const q=norm(source);
 for(const [f,raw] of Object.entries(args)){
    if(f==='selector')continue;
    let v=raw;
    const enumField=Array.isArray(resources[k].fields[f]);
    // Names, literal text, date/time must come from this request. Never use made-up text.
    if(!enumField&&v&&!q.includes(norm(v))){
        // Dates/times produced in canonical form must correspond to an explicit source.
        if(dateKeys.includes(f)&&validDate(v)&&parseJKDate(source).value===v){out[f]=v;continue;}
        throw new Error('No pude verificar el campo '+names[f]+' en lo que me dijiste.');
    }
    if(dateKeys.includes(f)&&v&&!validDate(v)){
        v=parseJKDate(v).value;
        if(!v)throw new Error('No entendí la fecha de '+names[f]+'.');
    }
    if(timeKeys.includes(f)&&v&&!validTime(v)){
        const t=parseJKTime('a las '+v);
        if(!t.value)throw new Error('No entendí '+names[f]+'. Usa una hora completa.');
        v=t.value;
    }
    if((f==='credits'||f==='room')&&v){
        const n=spokenInteger(v);
        if(n!==null)v=String(n);
        else if(f==='credits'&&/^\d+[.,]\d+$/.test(v))v=v.replace(',','.');
        else if(f==='credits')throw new Error('No entendí los créditos. Indica un número.');
    }
    out[f]=v;
 }
 if(k==='note'&&out.type==='checklist'&&out.content)out.content=out.content.split(/[,;\n]|\s+y\s+/i).map(x=>x.trim()).filter(Boolean).join('\n');
 return out;
}
function validateValues(k,values,c){
 const spec=resources[k],out={...values};
 for(const key of Object.keys(out)){
    if(!has(spec.fields,key))throw new Error('Campo fuera del contrato.');
    const v=out[key];
    if(typeof v!=='string')throw new Error('Campo inválido.');
    if(Array.isArray(spec.fields[key])&&!spec.fields[key].includes(v))throw new Error('Selecciona '+names[key]+'.');
    if(dateKeys.includes(key)&&v&&!validDate(v))throw new Error('Fecha inválida: '+names[key]+'.');
    if(timeKeys.includes(key)&&v&&!validTime(v))throw new Error('Hora inválida: '+names[key]+'.');
    if(v.length>(['title','name'].includes(key)?100:key==='content'?(letter(k)?3000:2000):key==='description'?1000:key==='sender'||key==='recipient'?50:150))throw new Error('Valor demasiado largo: '+names[key]+'.');
 }
 for(const f of spec.required)if(!out[f]?.trim())throw new Error('Completa '+names[f]+'.');
 if(letter(k)&&out.openDate&&out.openDate<parseJKDate('hoy').value)throw new Error('La fecha de apertura no puede estar en el pasado.');
 if(k==='cycle'&&out.endDate<out.startDate)throw new Error('La fecha final no puede ser anterior al inicio.');
 if(k==='schedule'&&(!out.startTime||!out.endTime||out.endTime<=out.startTime))throw new Error('Revisa el horario de clase.');
 if(k==='course'&&out.credits&&(!Number.isFinite(Number(out.credits))||Number(out.credits)<0))throw new Error('Créditos inválidos.');
 if(k==='course'&&!/^#[0-9a-f]{6}$/i.test(out.color))throw new Error('Color inválido.');
 if(['schedule','academic'].includes(k)){
    const course=exact(c.courses,out.course,'course');
    if(!course)throw new Error('Selecciona el curso.');
    out.courseId=Number(course.id);delete out.course;
 }
 return out;
}
function payload(k,v,c,current){
 const {courseId,...fields}=v;
 if(k==='moment')return {...fields,...(!current?{photo:null,photoOptimizationVersion:0}:{})};
 if(['specialDate','sharedDate'].includes(k))return {...fields,annual:fields.annual==='true',reminderEnabled:current?.reminderEnabled??current?.reminder_enabled??false,reminderTime:current?.reminderTime??current?.reminder_time??'09:00',reminderDays:current?.reminderDays??current?.reminder_days??[]};
 if(letter(k))return {...fields,reminderEnabled:current?.reminderEnabled??current?.draft?.reminderEnabled??false,reminderTime:current?.reminderTime??current?.draft?.reminderTime??'09:00'};
 if(k==='cycle')return {...fields,active:fields.active==='true'};
 if(k==='course')return {...fields,credits:fields.credits===''?null:Number(fields.credits),cycleId:Number(c.cycleId)};
 if(k==='schedule')return {...fields,courseId,day:['domingo','lunes','martes','miercoles','jueves','viernes','sabado'].indexOf(fields.day),reminderEnabled:current?.reminderEnabled??false,reminders:current?.reminders??[]};
 if(k==='academic')return {...fields,courseId,cycleId:Number(c.cycleId),...(!current?{location:'',priority:'normal',reminders:[]}:{})};
 return fields;
}
function nav(k,extra={}){
 if(k==='note')return {page:'notes'};
 if(k==='event')return {page:'calendar'};
 if(study(k))return {page:'university',...extra};
 return {page:'dalia',mode:shared(k)?'shared':'personal',space:/moment/i.test(k)?'moments':/wish/i.test(k)?'wishes':/letter/i.test(k)?'letters':'dates'};
}
function listMessage(k,rows,c){
 const mode=shared(k)?(c.connected?' de Nuestro espacio':' de la copia local de Nuestro espacio (puede estar desactualizada)'):'';
 if(!rows.length)return message('No encontré '+resources[k].label+' en este módulo'+mode+'.',k);
 return message('Encontré '+rows.length+' registro'+(rows.length===1?'':'s')+mode+':\n'+rows.slice(0,10).map(r=>'• '+titleOf(r,k)+(r.date||r.targetDate||r.dueDate?' — '+(r.date||r.targetDate||r.dueDate):'')+(r.status==='completed'?' (completado)':r._pendingOperation?' (pendiente de sincronizar)':'')).join('\n')+(rows.length>10?'\nHay más registros; abre el módulo para verlos.':''),k);
}
export async function prepareAgentPlan(plan,source,{tools}){
 const p=validatePlan(plan,tools);
 if(!p)return {text:'No pude separar con seguridad lo que quieres hacer. Indícame el registro y el cambio; no guardé nada.'};
 const {resource:k,op,args}=p;
 if(['event','note','schedule','academic','specialDate','sharedDate','letter','sharedLetter'].includes(k)&&['create','edit','send'].includes(op)&&/\b(?:recordatorio|recordatorios|ubicacion|prioridad|repeticion|aviso|avisos)\b/.test(norm(source))&&!Object.values(args).some(v=>/\b(?:recordatorio|recordatorios|ubicacion|prioridad|repeticion|aviso|avisos)\b/.test(norm(v)))){
    return message('Para configurar esos avisos o campos adicionales, abre el módulo. No voy a omitirlos.',k);
 }
 const c=await getContext(k);
 if(op==='list')return listMessage(k,await rowsFor(k,c),c);
 let row=null;
 if(!['create','send'].includes(op)){
    if(!args.selector||!norm(source).includes(norm(args.selector)))throw new Error('Dime el título exacto del registro que quieres modificar.');
    row=exact(await rowsFor(k,c),args.selector,k);
    if(!row)throw new Error('Selecciona un registro.');
    if(shared(k)&&row.author_id!==c.accountId)throw new Error('Solo puedes cambiar tus propios registros compartidos.');
    if(k==='sharedLetter'&&row.status!=='draft')throw new Error('Solo puedes cambiar borradores de cartas que aún no se hayan enviado.');
    if(k==='letter'&&op==='edit'&&row.status!=='opened'&&!letters.canOpenLetter(row))return {...message('La carta está sellada hasta su fecha. No puedo mostrar su contenido antes.',k),navigation:nav(k)};
 }
 const fields=normalizeFields(k,args,source);
 if(op==='edit'&&k==='note'&&('type'in fields||row.type==='checklist'&&'content'in fields))return {text:'Para cambiar el tipo o los elementos de una lista, usa Notas; así no se pierden las marcas.',navigation:nav(k)};
 const base=row&&['edit'].includes(op)?fieldsFromRow(k,row,c):defaults(k,c);
 const values={...base,...fields};
 const missing=resources[k].required.filter(f=>!values[f]?.trim());
 const guidance=missing.length?'Me falta '+missing.map(f=>names[f].toLowerCase()).join(', ')+'. Puedes completarlo en la tarjeta. Aún no guardé nada.':'';
 if(k==='note'&&op==='create')return {text:guidance||'Preparé la nota. Revisa los campos y confirma.',draft:{kind:'note',...values,issues:[]}};
 if(k==='event'&&op==='create'&&values.allDay==='true'&&(values.time||values.endTime))throw new Error('Una actividad de todo el día no puede tener horas.');
 if(k==='event'&&op==='create')return {text:guidance||(!values.time&&values.allDay!=='true'?'¿A qué hora será? Puedes seleccionar todo el día en la tarjeta.':'Preparé la actividad. Revisa los campos, el horario y confirma.'),draft:{kind:'event',...values,allDay:values.allDay==='true',reminderEnabled:false,reminderMinutes:0,issues:[]}};
 if(['note','event'].includes(k)){
    if(k==='note'&&row.type==='checklist'&&op==='edit')delete values.content;
    return {text:'Encontré «'+titleOf(row,k)+'». Revisa la tarjeta antes de confirmar.',draft:{kind:'record',target:k,op,id:row.id,label:titleOf(row,k)+(k==='event'?' — '+row.date+' '+(row.time||'Todo el día'):''),version:snap(row),fields:{...values,...(k==='event'?{allDay:values.allDay==='true'}:{})},issues:[]}};
 }
 const draft={kind:'agent',resource:k,op,scope:scopeOf(c),label:resources[k].label,recordTitle:row?titleOf(row,k):'',id:row?.id??null,version:row?recordVersion(k,row):null,values,courseChoices:c.courses?.map(v=>v.name)||[],scopeLabel:shared(k)?'Nuestro espacio · '+c.partnerName:study(k)?(c.cycleName||'Mis estudios'):'Mi espacio',private:letter(k)};
 return {...message((['create','send'].includes(op)&&guidance)||opLabels[op]+' '+resources[k].label+'. Revisa los datos y confirma. Aún no guardé nada.',k),draft};
}
export async function prepareJKAgent(text,{scope,pending,modelReady,generate=generateJKToolPlan}={}){
 if(pending?.kind==='agent'){
    if(/^(?:cancela\w*|cancelar|olvida\w*|no lo guardes)/.test(norm(text)))return {...message('Cancelé el borrador. No hice cambios.',pending.resource),draft:null};
    if(['create','send','edit'].includes(pending.op)&&!intentFor(text)){
      try{
        const parsed=fieldValues(text,pending.resource);
        if(parsed?.hits&&!parsed.unresolved.length&&Object.keys(parsed.args).length){
          const fields=normalizeFields(pending.resource,parsed.args,text);
          return {...message('Actualicé los datos del borrador. Revísalos antes de confirmar.',pending.resource),draft:{...pending,values:{...pending.values,...fields}}};
        }
      }catch(e){return message('No pude interpretar ese campo. Corrígelo en la tarjeta; no guardé nada.',pending.resource);}
    }
    return message('Revisa o modifica los campos de la tarjeta. Confirma o cancela antes de otra operación.',pending.resource);
 }
 if(pending)return null;
 const q=norm(text);
 if(/\b(?:mi espacio|espacio local)\b/.test(q)&&/\b(?:nuestro espacio|espacio compartido)\b/.test(q))return {text:'¿En Mi espacio o en Nuestro espacio? No hice cambios.'};
 if(/\b(?:importa\w*|sube\w*|abre\w*|carga\w*)\b.*\b(?:pdf|horario de clases|horario pdf)\b/.test(q)){
    return {text:'Te llevo a Importar horario. Selecciona el PDF y revisa los datos que detecte The Time.',navigation:{page:'university',section:'import'}};
 }
 if(/\b(?:foto|fotografia|imagen)\b/.test(q)&&/\b(?:recuerdo|momento)\b/.test(q)&&/\b(?:crea\w*|crees|agreg\w*|sube\w*|adjunta\w*)\b/.test(q)){
    const k=/\b(?:nuestro espacio|compartido|compartida)\b/.test(q)?'sharedMoment':'moment';
    return {text:'Para adjuntar una foto necesito que la selecciones. Te llevo a Recuerdos.',navigation:nav(k)};
 }
 if(/\b(?:borra\w*|elimina\w*)\b.*\b(?:ciclo|curso)\b/.test(q)&&! /\b(?:tarea|actividad academica|horario|clase|examen)\b/.test(q))return {text:'Eliminar un ciclo o curso afecta también sus horarios y actividades. Te llevo a Universidad para revisar y confirmar esa eliminación.',navigation:{page:'university'}};
 const keys=candidates(text,scope);
 if(!keys.length)return null;
 // Agenda y notas conservan rutas rápidas ya comprobadas; invoca este
 // planificador cuando estén incompletas o el usuario pida operaciones nuevas.
 const tools=operationOptions(text,keys);
 if(!tools.length)return null;
 if(/(?:[,;]|\by)\s+(?:luego\s+|tambien\s+|ademas\s+)?(?:elimina|borra|crea|agrega|envia|manda)\s+(?:mi|mis|la|el|otra|otro|una|un)\s+(?:nota|actividad|evento|lista|recuerdo|deseo|fecha especial|carta|curso|ciclo)\b/i.test(text))return message('Vamos a preparar una operación a la vez para no mezclar registros. No hice cambios.',keys.find(letter));
 try{
    const direct=explicitFieldPlan(text,tools)||await directRecordPlan(text,tools);
    if(!direct&&!modelReady)return message('Para interpretar esa operación necesito que el modelo local esté listo. No hice cambios.',keys.find(letter));
    const proposal=direct||await generate(makePlanRequest(text,tools),grammarFor(tools));
    if(proposal===null)return {text:'Solicitud cancelada. No hice cambios.'};
    return await prepareAgentPlan(proposal,text,{tools});
 }catch(e){
    // Never send the request to the unrestricted parser after a failed plan.
    return message('No pude preparar esa operación con seguridad. '+(e.message&&/^(?:No encontré|Hay varios|Dime el título|Selecciona|Mis estudios|El apartado|Inicia sesión|No hay una vinculación|No tienes|No pude verificar|No entendí|Solo puedes)/.test(e.message)?e.message.replace(/\s*No hice cambios\.?$/i,''):'Revisa los datos o abre el módulo.')+' No hice cambios.',keys.find(letter));
 }
}
async function commitShared(d,v,c,row){
 const k=d.resource,sc={accountId:c.accountId,coupleId:c.coupleId};
 if(k==='sharedLetter'){
    if(d.op==='delete'){
      await discardSharedLetter({...sc,letterId:row.id});
      if((await getLocalSharedLetters(sc)).some(x=>x.remoteId===row.id))throw uncertain('No pude verificar que se eliminó el borrador.');
      return 'Eliminé el borrador de carta. No se envió nada.';
    }
    const id=await saveSharedLetterDraft({...sc,letterId:d.op==='edit'?row.id:null,values:payload(k,v,c,row)});
    if(d.op==='send')await queueSharedLetter({...sc,letterId:id});
    // Sync only after queue successfully committed, never report delivery
    // from a network status alone.
    if(d.op==='send'&&c.connected)try{await syncSharedLetters({accountId:c.accountId,activeCoupleId:c.coupleId,force:true});}catch{}
    const saved=(await getLocalSharedLetters(sc)).find(x=>x.remoteId===id);
    if(!saved)throw uncertain('No pude verificar el estado de la carta. Revisa Cartas antes de enviarla otra vez.');
    return d.op==='send'?'La carta quedó preparada para enviarse a tu vínculo de Nuestro espacio. Revisa su estado en Cartas; no confirmo la entrega.':'Guardé el borrador de carta en Nuestro espacio; aún no se ha enviado.';
 }
 if(k==='sharedMoment'){
    await queueOfflineMoment({...sc,momentId:row?.id,operation:d.op==='edit'?'update':d.op,values:v});
    if(c.connected)try{await syncSharedMomentOperations(sc);}catch{}
 }else{
    await queueSharedPlanChange({...sc,kind:kindOf(k),row,operation:d.op==='create'?'create':d.op==='delete'?'delete':'update',values:['create','edit'].includes(d.op)?payload(k,v,c,row):undefined,completed:d.op==='complete'?true:d.op==='reopen'?false:undefined});
    if(c.connected)try{await syncSharedPlanOperations(sc);}catch{}
 }
 return 'Registré la operación en la cola segura de Nuestro espacio. Puedes revisar su estado en el módulo; no confirmo la sincronización remota.';
}
export async function executeJKAgentDraft(d){
 const k=d.resource,spec=resources[k];
 if(d.kind!=='agent'||!spec||!spec.ops.includes(d.op)||['note','event'].includes(k)||d.op==='list')throw new Error('Operación inválida.');
 const c=await getContext(k);assertScope(d,c);
 let row=null;
 if(!['create','send'].includes(d.op)){
    row=(await rowsFor(k,c)).find(r=>r.id===d.id);
    if(!row||recordVersion(k,row)!==d.version)throw uncertain('El registro ha cambiado. Vuelve a preparar la operación.');
    if(shared(k)&&row.author_id!==c.accountId)throw uncertain('No puedes modificar un registro ajeno.');
    if(k==='sharedLetter'&&row.status!=='draft')throw uncertain('El borrador ya no está disponible.');
    if(k==='letter'&&d.op==='edit'&&row.status!=='opened'&&!letters.canOpenLetter(row))throw uncertain('La carta está sellada.');
 }
 const v=['create','edit','send'].includes(d.op)?validateValues(k,d.values,c):null;
 if(shared(k)){
    try{return await commitShared(d,v,c,row);}
    catch(e){throw uncertain('No pude comprobar el estado de la operación compartida. Revisa Nuestro espacio antes de repetirla.');}
 }
 const adapter=local[k],fn=adapter[d.op];
 if(!fn)throw new Error('Acción no disponible.');
 try{
    const id=d.op==='create'?await fn(payload(k,v,c,row)):d.id;
    if(d.op!=='create')await fn(id,...(d.op==='edit'?[payload(k,v,c,row)]:[]));
    const saved=await db[adapter.table].get(Number(id));
    if(d.op==='delete'?!!saved:!saved)throw new Error('No se verificó.');
    if(d.op==='complete'&&saved.status!=='completed'||d.op==='reopen'&&saved.status!=='pending'||d.op==='activate'&&!saved.active)throw new Error('Estado no verificado.');
    if(['create','edit'].includes(d.op)){
      const data=payload(k,v,c,row);
      for(const [f,val] of Object.entries(data))if(!['photo','reminders','reminderDays'].includes(f)&&saved[f]!==val)throw new Error('Campo no verificado.');
    }
    if(k==='academic'&&d.op!=='delete'){
      const ev=saved.eventId?await db.events.get(saved.eventId):null;
      if(!ev||ev.academicTaskId!==saved.id||ev.title!==saved.title)throw new Error('Agenda no verificada.');
    }
    return (d.op==='delete'?'Eliminé':d.op==='create'?'Guardé':'Actualicé')+(letter(k)?' la carta':' «'+titleOf(saved||row,k)+'»')+(k==='academic'?' y comprobé su vínculo con Agenda':special(k)?' en Mi espacio. No se envió nada a tu pareja':'')+'.';
 }catch(e){throw uncertain('No pude verificar el resultado. Revisa el módulo antes de repetir la operación.');}
}

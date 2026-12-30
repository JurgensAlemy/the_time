import { db } from './database';
import { getProfile } from './profileService';
import { getWishes, createWish } from './wishService';
import { getMoments, createMoment } from './momentService';
import { getSpecialDates, createSpecialDate } from './specialDateService';
import { getLetters } from './letterService';
import { commandText, normalized, localDate, validDate, validTime, parseJKDate } from './jkActionParser';
import { naturalJK, readableDate, joinSpoken } from './jkResponseStyle';

const wishCategories=['travel','date','shopping','experience','other'];
const dateCategories=['anniversary','birthday','romantic','celebration','other'];
const safe=(v,max=100)=>String(v??'').trim().slice(0,max);
const key=v=>normalized(v).trim().replace(/^[«"“]+|[»"”]+$/g,'');
const categoryNames={wish:'deseo',moment:'recuerdo',date:'fecha especial'};

function isEnabled(profile) { return profile?.hasSpecialPerson===true&&profile?.specialSectionEnabled===true; }
const inactive='Tu apartado especial está desactivado. Puedes activarlo en Ajustes si quieres consultar o guardar tus recuerdos y planes.';
const ordinal=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
function fromDate(s) {
    const [y,m,d]=String(s).split('-').map(Number);
    return new Date(y,m-1,d,12);
}
function nextDate(date,annual,now=new Date()) {
    if(!validDate(date))return null;
    const first=fromDate(date),today=fromDate(localDate(now));
    if(!annual)return {date,days:ordinal(first)-ordinal(today)};
    function inYear(year) {
        const month=first.getMonth(),last=new Date(year,month+1,0,12).getDate();
        return new Date(year,month,Math.min(first.getDate(),last),12);
    }
    let next=inYear(Math.max(first.getFullYear(),today.getFullYear()));
    if(ordinal(next)<ordinal(today))next=inYear(next.getFullYear()+1);
    return {date:localDate(next),days:ordinal(next)-ordinal(today)};
}
function daysText(days) {
    return days===0?'es hoy':days===1?'falta un día':days>1?'faltan '+days+' días':days===-1?'fue ayer':'fue hace '+Math.abs(days)+' días';
}
function elapsed(date,now) {
    const start=fromDate(date),today=fromDate(localDate(now));
    if(ordinal(start)>ordinal(today))return null;
    // Meses completos desde el aniversario, con ajuste al final de mes.
    let months=(today.getFullYear()-start.getFullYear())*12+today.getMonth()-start.getMonth();
    function atMonth(n) {
        const base=new Date(start.getFullYear(),start.getMonth()+n,1,12);
        const last=new Date(base.getFullYear(),base.getMonth()+1,0,12).getDate();
        return new Date(base.getFullYear(),base.getMonth(),Math.min(start.getDate(),last),12);
    }
    if(ordinal(atMonth(months))>ordinal(today))months--;
    const years=Math.floor(months/12),remaining=months%12,days=ordinal(today)-ordinal(atMonth(months));
    const parts=[years?years+' '+(years===1?'año':'años'):'',remaining?remaining+' '+(remaining===1?'mes':'meses'):'',days?days+' '+(days===1?'día':'días'):''].filter(Boolean);
    return joinSpoken(parts)||'menos de un día';
}

export function inferJKSpecial(input,assistantName='') {
    const text=commandText(input,assistantName),q=normalized(text);
    if(!q||/^(?:recuerda que|recuerda\s*:|acuerdate de que|como (?:puedo|se puede|funciona)|explicame como|que es|que significa)/.test(q))return null;
    // Los datos de pareja sincronizados requieren su propia autorización y contexto de cuenta.
    // No usar el módulo local para fingir una consulta del espacio compartido.
    if(/\b(?:nuestro espacio|espacio compartido|apartado compartido|recuerdos compartidos|cartas compartidas|deseos compartidos|fechas compartidas)\b/.test(q)&&/^(?:que|cual|cuant|dime|muestr|consult|revisa|lee|ver|crea|guard|registra|edita|elimina|envia|manda|anota|mis|nuestro|en nuestro|busca|abre|lleva|entra|quiero)/.test(q))return {kind:'shared'};
    const create=/^(?:cre(?:a(?:me|r)?|es)|agreg(?:a(?:me|r)?|ues)|guard(?:a(?:me|r)?|es)|registr(?:a(?:me|r)?|es)|anot(?:a(?:me|r)?|es)|escrib(?:e(?:me|r)?|as))\s+(?:un(?:a|o)?\s+)?(deseo|recuerdo|momento|fecha especial|carta)\b\s*/.exec(q);
    if(create) {
        if(create[1]==='carta')return {kind:'letterProtected'};
        // "recuerdo" puede ser memoria del asistente; exigir la indicación explícita al usar esa palabra.
        if(create[1]==='recuerdo'&&!/\b(?:especial|pareja|juntos|moshito|apartado especial|titulado|con titulo)\b/.test(q))return {kind:'clarifyMemory'};
        return {kind:'specialCreate',type:{deseo:'wish',recuerdo:'moment',momento:'moment','fecha especial':'date'}[create[1]],body:text.slice(create[0].length)};
    }
    const read=/^(?:que\b|cual(?:es)?\b|cuando\b|quien\b|cuant[oa]s?\b|como\b|en que\b|a que\b|dime\b|decir(?:me)?\b|digas\b|cuentame\b|muestr(?:a(?:me|r)?|es)\b|consult(?:a(?:me|r)?|es|arme)\b|revisa(?:me|r)?\b|ver\b|lee(?:me|r)?\b|leer(?:me)?\b|busca(?:me|r)?\b|saber\b|mis\b|mi\b|nuestros?\b|nuestras?\b|tengo\b|hay\b)/.test(q);
    if(read&&/\b(?:mi aniversario|nuestro aniversario|aniversario de (?:mi pareja|mi relacion)|cuanto tiempo (?:llevamos|tenemos) juntos|cuanto llevamos juntos|desde cuando estamos juntos|cuando empezamos nuestra relacion)\b/.test(q))return {kind:'anniversary',duration:/\b(?:cuanto tiempo|cuanto llevamos|desde cuando|cuando empezamos)\b/.test(q)};
    if(read&&/\b(?:mi persona especial|mi pareja|mi enamorad[ao]|mi novi[ao])\b/.test(q)&&/\b(?:como se llama|cual es (?:el )?nombre|que nombre|quien es)\b/.test(q))return {kind:'person'};
    const personal=/\b(?:mi|mis|nuestros?|nuestras?|tengo|tenemos|guardad[ao]s?|registrad[ao]s?|pareja|apartado especial)\b/.test(q)||/^(?:muestr|consult|revisa|lee|ver|busca)/.test(q);
    if(read&&personal&&/\b(?:deseos?)\b/.test(q))return {kind:'wishes',completed:/\b(?:cumplidos?|completados?)\b/.test(q),pending:/\bpendientes?\b/.test(q)};
    if(read&&personal&&/\b(?:momentos?|recuerdos especiales|nuestros recuerdos|recuerdos con mi pareja|recuerdos juntos)\b/.test(q))return {kind:'moments'};
    if(read&&personal&&/\b(?:fechas especiales|fecha especial|cumpleanos)\b/.test(q))return {kind:'dates'};
    if(read&&personal&&/\b(?:cartas?|sobres?)\b/.test(q))return {kind:'letters',details:!/\bcuant[oa]s?\b/.test(q)};
    if(/^(?:abre|abreme|desbloquea|lee|edita|modifica|borra|elimina|envia|manda|completa|marca|reabre)/.test(q)&&/\b(?:carta|deseo|recuerdo especial|momento|fecha especial)\b/.test(q))return {kind:'unsupportedSpecial'};
    if(/\b(?:mi apartado especial|mis recuerdos especiales|mis deseos|mis cartas|mis fechas especiales|nuestro aniversario|nuestra fecha especial)\b/.test(q))return {kind:'specialClarify'};
    return null;
}

function buildSpecialDraft(result,profile) {
    const body=result.body.trim(),q=normalized(body),type=result.type;
    const named=/\b(?:titulad[ao]|llamad[ao]|con (?:el )?titulo|que se llame|de titulo)\s*[:\"«]?\s+/.exec(q);
    const titleSource=named?body.slice(named.index+named[0].length):body.replace(/^(?:especial\s+|para mi pareja\s*|de pareja\s*)/i,'');
    const date=parseJKDate(body);
    const titleDate=parseJKDate(titleSource);
    let rawTitle=titleDate.start<0?titleSource:titleSource.slice(0,titleDate.start);
    rawTitle=rawTitle.replace(/\s+(?:para\s+el|para\s+la|para|el|del|de)\s*$/i,'').replace(/^(?:de|que|para)\s+/i,'').replace(/^[\"«\s]+|[\"»\s,.]+$/g,'').trim();
    if(/^(?:especial|para mi pareja|de pareja|para|de|el|una|un)$/i.test(rawTitle))rawTitle='';
    const issues=[date.issue].filter(Boolean);
    if(type!=='wish'&&!date.value&&!date.issue)issues.push('Selecciona la fecha.');
    const draft={kind:'special',type,title:safe(rawTitle,type==='wish'?100:150),date:date.value,description:'',category:type==='date'?'romantic':'other',annual:type==='date'&&/\b(?:cada ano|anual|todos los anos)\b/.test(q),reminderEnabled:false,reminderTime:'09:00',reminderDays:[0],personName:safe(profile.specialPersonName,60),issues};
    return {draft};
}

export async function processJKSpecial(result,pending,personality='cercano',now=new Date()) {
    if(result.kind==='shared')return {text:'Todavía no puedo consultar ni modificar Nuestro espacio compartido. Esta integración solo utiliza tu apartado especial local; no he enviado ni cambiado nada para tu pareja.'};
    if(result.kind==='clarifyMemory')return {text:'¿Quieres guardar un recuerdo en tu apartado especial o que lo recuerde en mi memoria? Para el apartado especial, dime «guarda un recuerdo especial» y su título.'};
    const profile=await getProfile();
    if(!isEnabled(profile))return {text:inactive};
    const person=safe(profile.specialPersonName,60)||'tu persona especial';
    if(result.kind==='person')return {text:naturalJK(profile.specialPersonName?'En tu perfil tienes registrada a '+person+' como tu persona especial.':'Todavía no tienes un nombre registrado para tu persona especial.',personality)};
    if(result.kind==='anniversary') {
        if(!validDate(profile.anniversaryDate))return {text:'Aún no tienes registrada la fecha del aniversario en tu perfil. Puedes añadirla en la configuración de tu persona especial.'};
        if(result.duration){
            const duration=elapsed(profile.anniversaryDate,now);
            return {text:naturalJK(duration?'Según la fecha que guardaste, llevan '+duration+' juntos. Su aniversario está registrado desde el '+readableDate(profile.anniversaryDate)+'.':'La fecha de inicio que registraste todavía está en el futuro: '+readableDate(profile.anniversaryDate)+'.',personality,1)};
        }
        const next=nextDate(profile.anniversaryDate,true,now);
        return {text:naturalJK('Su próximo aniversario es el '+readableDate(next.date)+'; '+daysText(next.days)+'.',personality)};
    }
    if(result.kind==='specialCreate') {
        if(pending)return {text:'Ya tienes una operación pendiente. Confírmala o cancélala antes de preparar otra.'};
        const {draft}=buildSpecialDraft(result,profile);
        const name=categoryNames[draft.type];
        return {draft,text:naturalJK('Te preparé '+(draft.type==='date'?'una '+name:'un '+name)+' para tu apartado especial local. '+(!draft.title?'Completa el título. ':'')+(draft.issues.length?draft.issues.join(' ')+' ':'')+'Confirma en la tarjeta cuando esté listo.',personality,1)};
    }
    if(result.kind==='wishes') {
        const all=await getWishes(),rows=all.filter(x=>(!result.completed||x.status==='completed')&&(!result.pending||x.status!=='completed'));
        const label=result.completed?'cumplidos':result.pending?'pendientes':'guardados';
        if(!rows.length)return {text:naturalJK('No tienes deseos '+label+' en tu apartado especial.',personality,2)};
        const lines=rows.slice(0,8).map(x=>safe(x.title)+(x.status==='completed'?' (cumplido)':'')+(validDate(x.targetDate)?', con fecha objetivo '+readableDate(x.targetDate):'')+'.');
        return {text:naturalJK('Tienes '+rows.length+' '+(rows.length===1?'deseo '+label.replace(/s$/,''):'deseos '+label)+' con '+person+':\n'+lines.join('\n')+(rows.length>8?'\nTe mostré los primeros ocho.':''),personality)};
    }
    if(result.kind==='moments') {
        const rows=await getMoments();
        if(!rows.length)return {text:naturalJK('Todavía no tienes momentos guardados en tu apartado especial.',personality,1)};
        return {text:naturalJK('Tienes '+rows.length+' '+(rows.length===1?'recuerdo guardado':'recuerdos guardados')+' en tu espacio local:\n'+rows.slice(0,8).map(x=>safe(x.title)+(validDate(x.date)?', del '+readableDate(x.date):'')+'.').join('\n')+(rows.length>8?'\nTe mostré los primeros ocho.':''),personality)};
    }
    if(result.kind==='dates') {
        const rows=(await getSpecialDates()).map(x=>({x,next:nextDate(x.date,Boolean(x.annual),now)})).filter(x=>x.next&&x.next.days>=0).sort((a,b)=>a.next.days-b.next.days);
        if(!rows.length)return {text:naturalJK('No tienes próximas fechas especiales registradas. El aniversario de tu perfil se consulta por separado.',personality,2)};
        return {text:naturalJK('Estas son tus próximas fechas especiales:\n'+rows.slice(0,8).map(({x,next})=>safe(x.title)+', el '+readableDate(next.date)+'; '+daysText(next.days)+'.').join('\n')+(rows.length>8?'\nTe mostré las primeras ocho.':''),personality)};
    }
    if(result.kind==='letters'){
        const rows=await getLetters(),today=localDate(now);
        const opened=rows.filter(x=>x.status==='opened').length;
        const future=rows.filter(x=>x.status!=='opened'&&validDate(x.openDate)&&x.openDate>today).sort((a,b)=>a.openDate.localeCompare(b.openDate));
        const sealed=rows.length-opened;
        return {text:naturalJK(rows.length?'Tienes '+rows.length+' '+(rows.length===1?'carta':'cartas')+' en el apartado especial: '+opened+' abiertas y '+sealed+' selladas.'+(future.length?' La próxima carta programada se puede abrir el '+readableDate(future[0].openDate)+'.':'')+(result.details?'\n'+rows.slice(0,8).map(x=>safe(x.title||'Sin título')+' — '+(x.status==='opened'?'abierta':validDate(x.openDate)&&x.openDate>today?'sellada hasta el '+readableDate(x.openDate):'sellada, disponible para abrir')+'.').join('\n')+(rows.length>8?'\nTe mostré las primeras ocho.':''):'')+' Puedes verlas en Cartas. No leeré su contenido en el chat ni abriré una carta por ti.':'Todavía no tienes cartas guardadas.',personality)};
    }
    if(result.kind==='letterProtected')return {text:'Por ahora crea la carta desde el apartado especial. Así conservamos la selección de papel, sobre, fecha de apertura y privacidad de su contenido.'};
    if(result.kind==='unsupportedSpecial')return {text:'Por ahora puedo consultar este apartado y preparar deseos, recuerdos y fechas especiales. Utiliza el módulo original para editar, eliminar, completar deseos o abrir cartas.'};
    return {text:'¿Quieres consultar tu aniversario, los deseos, momentos, fechas especiales o cartas del apartado especial local?'};
}

export async function executeJKSpecial(draft) {
    const profile=await getProfile();
    if(!isEnabled(profile)) {
        const err=new Error(inactive);err.uncertain=true;throw err;
    }
    if(!Object.hasOwn(categoryNames,draft.type))throw new Error('Tipo de registro inválido.');
    const title=String(draft.title??'').trim();
    if(!title||title.length>(draft.type==='wish'?100:150))throw new Error('Escribe un título válido.');
    const date=draft.date||'';
    if((draft.type!=='wish'||date)&&!validDate(date))throw new Error('Selecciona una fecha válida.');
    const description=String(draft.description??'').trim();
    if(description.length>3000)throw new Error('La descripción admite hasta 3000 caracteres.');
    let data={title,description},table,create;
    if(draft.type==='wish') {
        data={...data,targetDate:date,category:wishCategories.includes(draft.category)?draft.category:'other'};table=db.wishes;create=createWish;
    } else if(draft.type==='moment'){
        data={...data,date,photo:null,photoOptimizationVersion:0};table=db.moments;create=createMoment;
    } else {
        const reminderDays=Array.isArray(draft.reminderDays)?[...new Set(draft.reminderDays.map(Number))].filter(x=>[0,1,3,7].includes(x)):[];
        if(draft.reminderEnabled&&(!validTime(draft.reminderTime)||!reminderDays.length))throw new Error('Configura una hora y al menos un día de aviso.');
        data={...data,date,category:dateCategories.includes(draft.category)?draft.category:'romantic',annual:Boolean(draft.annual),reminderEnabled:Boolean(draft.reminderEnabled),reminderTime:draft.reminderTime||'09:00',reminderDays};table=db.specialDates;create=createSpecialDate;
    }
    try {
        const id=await create(data);
        const saved=await table.get(Number(id));
        if(!saved||saved.title!==title)throw new Error('No se verificó el registro.');
    } catch(cause) {
        const error=new Error('No pude comprobar si quedó guardado. Revisa el apartado especial antes de intentarlo otra vez.',{cause});error.uncertain=true;throw error;
    }
    return 'Listo, guardé «'+title+'» en tu apartado especial local.'+(draft.type==='date'&&draft.reminderEnabled?' Revisa el estado de sus avisos; no he verificado que Android los haya programado.':'')+' No se envió nada a tu pareja.';
}

// Parser local de español. No ejecuta acciones.
const DAYS = ['domingo','lunes','martes','miercoles','jueves','viernes','sabado'];
const MONTHS = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const NUMBERS = {
    una:1, uno:1, dos:2, tres:3, cuatro:4, cinco:5, seis:6, siete:7, ocho:8,
    nueve:9, diez:10, once:11, doce:12, trece:13, catorce:14, quince:15,
    dieciseis:16, diecisiete:17, dieciocho:18, diecinueve:19, veinte:20,
    veintiuna:21, veintiuno:21, veintidos:22, veintitres:23, treinta:30,
    cuarenta:40, cuarentaicinco:45, cincuenta:50,
};
export const REMINDERS = [0,5,15,30,60,120,1440,2880,10080];
const pad = n => String(n).padStart(2, '0');
const number = s => /^\d+$/.test(s ?? '') ? Number(s) : NUMBERS[s];

export const normalized = value => String(value ?? '').normalize('NFC').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const localDate = date => date.getFullYear() + '-' + pad(date.getMonth()+1) + '-' + pad(date.getDate());

export function addDays(value, days) {
    const d = new Date(value.getFullYear(), value.getMonth(), value.getDate() + days, 12);
    return d;
}

export function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
    const [y,m,d] = value.split('-').map(Number);
    if (y < 1900 || y > 2100) return false;
    const date = new Date(y,m-1,d,12);
    return localDate(date) === value;
}
export function validTime(value) { return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value ?? ''); }
function makeDate(y,m,d) {
    const value = String(y) + '-' + pad(m) + '-' + pad(d);
    return validDate(value) ? value : '';
}
function span(match, value, issue='') {
    return { value, start:match.index, end:match.index+match[0].length, issue };
}

export function parseJKDate(text, now = new Date()) {
    const q = normalized(text);
    let m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(q);
    if (m) {
        const date = makeDate(+m[1],+m[2],+m[3]);
        return span(m,date,date ? '' : 'La fecha indicada no es válida.');
    }
    m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(q);
    if (m) {
        let year = m[3] ? +m[3] : now.getFullYear();
        let date = makeDate(year,+m[2],+m[1]);
        if (!m[3] && date && date < localDate(now)) date = makeDate(year+1,+m[2],+m[1]);
        return span(m,date,date ? '' : 'La fecha indicada no es válida.');
    }
    m = new RegExp('(?:\\bel\\s+)?\\b(\\d{1,2})\\s+de\\s+(' + MONTHS.join('|') + ')(?:\\s+de\\s+(\\d{4}))?\\b').exec(q);
    if (m) {
        const month = MONTHS.indexOf(m[2])+1;
        const year = m[3] ? +m[3] : now.getFullYear();
        let date = makeDate(year,month,+m[1]);
        if (!m[3] && date && date < localDate(now)) date = makeDate(year+1,month,+m[1]);
        return span(m,date,date ? '' : 'La fecha indicada no es válida.');
    }
    m = /\bpasado\s+manana\b/.exec(q);
    if (m) return span(m,localDate(addDays(now,2)));
    m = /\b(?:hoy|esta noche|esta tarde|esta manana)\b/.exec(q);
    if (m) return span(m,localDate(now));
    for (const candidate of q.matchAll(/\bmanana\b/g)) {
        const before = q.slice(0,candidate.index);
        if (/(?:de|por|en)\s+la\s+$/.test(before) || /\ba\s+la\s+$/.test(before)) continue;
        return span(candidate,localDate(addDays(now,1)));
    }
    m = new RegExp('\\b(?:(?:el|este|proximo)\\s+)?(' + DAYS.join('|') + ')\\b').exec(q);
    if (m) {
        const target = DAYS.indexOf(m[1]);
        let delta = (target - now.getDay() + 7) % 7;
        if (m[0].startsWith('proximo') && delta === 0) delta = 7;
        return span(m,localDate(addDays(now,delta)));
    }
    return {value:'',start:-1,end:-1,issue:''};
}

export function parseJKTime(text) {
    const q = normalized(text);
    let m = /\b(?:al\s+)?mediodia\b/.exec(q);
    if (m) return span(m,'12:00');
    m = /\b(?:a\s+)?medianoche\b/.exec(q);
    if (m) return span(m,'00:00');
    const words = Object.keys(NUMBERS).join('|');
    const hour = '(\\d{1,2}|' + words + ')';
    const suffix = '(?:\\s*(a\\.?\\s*m\\.?|p\\.?\\s*m\\.?|de la manana|de la tarde|de la noche|de la madrugada))?';
    const minute = '(?:(?::(\\d{2}))|(?:\\s+y\\s+(media|cuarto|\\d{1,2}|' + words + ')))?';
    m = new RegExp(String.raw`\b(?:a\s+la(?:s)?|para\s+la(?:s)?|desde\s+la(?:s)?)\s+` + hour + minute + suffix + String.raw`(?=\s|[,.!?]|$)`).exec(q);
    // El patrón anterior permite expresiones de voz. La forma HH:mm explícita también.
    if (!m) {
        const clock = /\b(\d{1,2}):(\d{2})(?:\s*(a\.?\s*m\.?|p\.?\s*m\.?|de la manana|de la tarde|de la noche))?(?=\s|[,.!?]|$)/.exec(q);
        if (clock) {
            m = [...clock.slice(0,3),undefined,clock[3]];
            m.index = clock.index;
        }
    }
    if (!m) return {value:'',start:-1,end:-1,issue:''};
    let h=number(m[1]), mins=m[2]!=null ? +m[2] : m[3]==='media' ? 30 : m[3]==='cuarto' ? 15 : m[3] ? number(m[3]) : 0;
    const part = m[4] || '';
    if (!Number.isInteger(h) || !Number.isInteger(mins) || mins<0 || mins>59 || h<0 || h>23) return span(m,'','La hora indicada no es válida.');
    if (part) {
        if (h<1 || h>12) return span(m,'','Revisa la hora y si es a. m. o p. m.');
        const pm = /^p/.test(part) || /tarde|noche/.test(part);
        h = h % 12 + (pm ? 12 : 0);
    } else if (h>=1 && h<=12 && m[2]==null) {
        return span(m,'','Indica si la hora es de la mañana o de la tarde.');
    }
    return span(m,pad(h)+':'+pad(mins));
}

function cut(text, parts) {
    let out = text.normalize('NFC');
    const cuts = parts.filter(p=>p && p.start>=0).sort((a,b)=>b.start-a.start);
    for (const p of cuts) out = out.slice(0,p.start)+' '+out.slice(p.end);
    return out.replace(/\s+/g,' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g,'').trim();
}

function parseReminder(text, defaultValue) {
    const q = normalized(text);
    let m = /\b(?:con\s+(?:un\s+)?recordatorio\s+(?:de\s+)?|avisame\s+|recuerdame\s+)(\d+)\s+(minutos?|horas?|dias?)\s+antes\b/.exec(q);
    if (m) {
        const minutes = Number(m[1])*(m[2].startsWith('hora')?60:m[2].startsWith('dia')?1440:1);
        return {...span(m,REMINDERS.includes(minutes)?minutes:0,REMINDERS.includes(minutes)?'':'Selecciona un recordatorio disponible.'),enabled:true};
    }
    m=/\b(?:sin recordatorio|sin avisarme|sin notificacion)\b/.exec(q);
    if (m) return {...span(m,null),enabled:false};
    m=/\b(?:con recordatorio|con aviso|avisame a la hora)\b/.exec(q);
    if (m) return {...span(m,0),enabled:true};
    return {value:defaultValue?0:null,enabled:defaultValue,start:-1,end:-1,issue:''};
}

function removeLeadingArticle(value) {
    return value.replace(/^(?:un|una|el|la)\s+(?=\S)/i,'').trim();
}

// Limpia solo fórmulas conversacionales al inicio y al final, no el interior de una nota.
export function commandText(input, assistantName='') {
    let text=String(input??'').trim().normalize('NFC').replace(/^[¿¡\s]+/,'');
    const name=normalized(assistantName).trim();
    const lead=/^(?:(?:ok(?:ay|ey)?|vale|bueno|bien|perfecto|listo|claro|ahora|entonces|ya|a ver|mira|oye|hola|jk|por favor|porfa|una pregunta|una consulta|una cosita|a continuacion|quisiera saber|queria saber|queria consultarte|te queria pedir que|te quiero pedir que|te queria pedir|te quiero pedir|te queria preguntar|una duda|en fin|o sea|osea|en todo caso|en realidad|eh+|em+|mmm+|um+|este+(?!\s+(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|mes|ano|ciclo|curso|evento|ano)))\b[\s,.:;!¿¡-]*|(?:me gustaria saber|gustaria saber|me gustaria que|gustaria que|me gustaria|gustaria|me harias el favor de|harias el favor de|hazme el favor de|me podrias ayudar a|me puedes|me podrias|podrias ayudarme a|no se si puedes|no se si podrias|puedes|podrias|quiero que|quisiera que|necesito que|quisiera|quiero|me)\b[\s,.:;!¿¡-]+)/;
    for(let i=0;i<24;i++) {
        const q=normalized(text);
        if(name && (q===name || q.startsWith(name+' ') || q.startsWith(name+',') || q.startsWith(name+':'))) {
            text=text.slice(name.length).replace(/^[\s,.:;]+/,''); continue;
        }
        const m=lead.exec(q);
        if(!m || !m[0])break;
        text=text.slice(m[0].length).replace(/^[\s,.:;¿¡!]+/,'');
    }
    return text.replace(/[\s,;.!?¡¿]*(?:por favor|porfa|porfis|si es posible|gracias)[\s,.!?¡¿]*$/iu,'').replace(/[!?¡¿]+$/,'').trim();
}

function makeEventDraft(text, prefix, isReminder, now) {
    const body = text.slice(prefix[0].length).trim();
    const date=parseJKDate(body,now), time=parseJKTime(body), reminder=parseReminder(body,isReminder);
    const allDayMatch=/\b(?:todo el dia|sin hora)\b/.exec(normalized(body));
    const allDay=Boolean(allDayMatch);
    const cleaned=cut(body,[date,time,reminder,allDayMatch?span(allDayMatch,''):null]);
    const named=/\b(?:que (?:se llame|tenga (?:de|como) titulo)|con (?:el )?titulo|de titulo|titulad[ao]|llamad[ao])\s*[:"«]?\s+(.+)/.exec(normalized(cleaned));
    const title=(named ? cleaned.slice(named.index+named[0].length-named[1].length) : cleaned)
        .replace(/^["«]|["»]$/g,'').replace(/^(?:para|a)\s+/i,'')
        .replace(/\b(?:por favor|porfa)\b/gi,'').replace(/\s+(?:para|el|a las?)\s*$/i,'').replace(/\s+/g,' ').trim();
    return {
        kind:'event', title:/^(?:para|el|la|a|en|de|que)$/i.test(title)?'':removeLeadingArticle(title).slice(0,100), description:'',
        date:date.value, time:allDay?'':time.value, endTime:'', allDay,
        category:'personal', reminderEnabled:reminder.enabled, reminderMinutes:reminder.value ?? 0,
        issues:[date.issue,time.issue,reminder.issue].filter(Boolean),
    };
}

function makeNoteDraft(text,prefix,checklist=false) {
    const body=text.slice(prefix[0].length).trim();
    const q=normalized(body);
    const explicit=/^(?:titulad[ao]|con titulo|llamad[ao])\s+(.+?)\s+(?:con el contenido|que diga|con texto|con|:)\s*(.+)$/is.exec(body);
    const titledList=/^(?:de\s+)?(.+?)\s+(?:con|que tenga)\s+(.+)$/is.exec(body);
    if (checklist) {
        const title=(titledList?.[1] || 'Lista').trim().slice(0,100);
        const items=(titledList?.[2] || body).split(/[,;\n]|\s+y\s+/i).map(x=>x.trim()).filter(Boolean).join('\n');
        return {kind:'note',title,content:items,category:'personal',type:'checklist',issues:[]};
    }
    const content=(explicit?.[2] || body.slice((/^(?:que diga|con el contenido|con el texto)\s+/.exec(q)?.[0]||'').length)).trim();
    return {kind:'note',title:(explicit?.[1] || content.split(/[.!?\n]/)[0].slice(0,50)).trim().slice(0,100),content:content.slice(0,2000),category:'personal',type:'text',issues:[]};
}

const EVENT_WORD='(?:actividades?|actividad|eventos?|citas?|reuniones?|reunion|recordatorios?|tareas?|pendientes?|compromisos?|planes?)';
const APP_WORD=new RegExp(String.raw`\b(?:agenda|notas?|listas?|calendario|`+EVENT_WORD+String.raw`)\b`);
const READ_VERB='(?:muestr(?:a(?:me|r)?|es)|ens[eñ]n?(?:a(?:me|r)?|es)|ense(?:na(?:me|r)?|nes)|dime|decir(?:me)?|digas|consult(?:a(?:me|r|s)?|es|arme)|revisa(?:me|r|s)?|ver|leer(?:me)?|lee(?:me|r)?|leeme|busca(?:me|r)?|encuentra(?:me|r)?|lista(?:me|r)?|saber|repasa(?:me)?|cuales son|que hay en)';
const CREATE_VERB='(?:cre(?:a(?:me|r)?|es)|agreg(?:a(?:me|r)?|ues)|guard(?:a(?:me|r)?|es)|registr(?:a(?:me|r)?|es)|anot(?:a(?:me|r)?|es)|haz(?:me)?|hacer|escrib(?:e(?:me|r)?|as))';
const ARTICLE='(?:(?:todos|todas)\\s+)?(?:(?:un|una|el|la|los|las|mi|mis)\\s+)?';


// La solicitud de edición puede incluir varios cambios en lenguaje natural.
// Se separa el título ORIGINAL de las instrucciones NUEVAS; nunca se cambia por semejanza.
const EDIT_VERB='(?:edit(?:a(?:me|r)?|es)|modific(?:a(?:me|r)?|ues)|actualiz(?:a(?:me|r)?|es)|cambi(?:a(?:me|r)?|es)|renombr(?:a(?:me|r)?|es)|reprogram(?:a(?:me|r)?|es)|muev(?:e(?:me)?|as)|mover)';
const RECORD_NOUN='(?:nota|lista|actividad|evento|cita|reunion|recordatorio|tarea)';
const CHANGE_START=/(?:(?:\s*,\s*|\s+(?:y\s+)?)(?=(?:quiero|quisiera|necesito|preciso)(?:\s+que)?\s+(?:le\s+|se\s+|me\s+|la\s+|lo\s+)?(?:pong|cambi|edit|modifi|llam|muev|reprogram)|(?:que\s+)?(?:le\s+|se\s+|me\s+|la\s+|lo\s+)?(?:pongas?|ponle|pon|cambia|cambies?|cambiale|modifica|modifiques?|modificale|llame|llames|mueve|muevas?|muevela|reprograma|reprogrames?)\b|(?:que\s+)?(?:su\s+)?(?:titulo|nombre|hora|horario|fecha|descripcion|contenido)\s+(?:sea|a|por)|para que\b))/;
const cleanSelector=value=>{
    const text=String(value||'').trim();
    const m=/^(?:que (?:tiene|lleva) (?:de|como) (?:titulo|nombre)|(?:con|de) (?:el )?(?:titulo|nombre)|titulad[ao]|llamad[ao])\s*[:\s]+/.exec(normalized(text));
    return m?text.slice(m[0].length).trim():text;
};
const trimValue=value=>String(value||'').replace(/^[\s:,"«“]+|[\s,."»”!?]+$/g,'').trim();
function splitEditText(value) {
    const q=normalized(value), m=CHANGE_START.exec(q);
    if(!m)return {selector:cleanSelector(value),instructions:''};
    return {selector:cleanSelector(value.slice(0,m.index)),instructions:value.slice(m.index+m[0].length).trim()};
}
function parseMutation(text,body) {
    // "Cambia el título de la actividad X a Y" / "cambia la hora de la actividad X a las 3..."
    const direct=new RegExp('^'+EDIT_VERB+String.raw`\s+(?:el |la |su )?(titulo|nombre|hora|horario|fecha|descripcion|contenido)\s+de\s+(?:(?:la|el|mi)\s+)?(`+RECORD_NOUN+String.raw`)\b\s+(.+)$`).exec(body);
    if(direct) {
        const rest=text.slice(text.length-direct[3].length);
        const explicit=/\s+(?:a|por)\s+/.exec(normalized(rest));
        if(explicit){
            const field=direct[1], value=rest.slice(explicit.index+explicit[0].length);
            return {kind:'mutation',op:'edit',target:['nota','lista'].includes(direct[2])?'note':'event',selector:cleanSelector(rest.slice(0,explicit.index)),instructions:(['hora','horario'].includes(field)?'cambia la hora a ':field==='fecha'?'cambia la fecha a ':field==='descripcion'?'cambia la descripción a ':field==='contenido'?'cambia el contenido a ':'cambia el título a ')+value};
        }
    }
    const m=new RegExp(String.raw`^(elimin(?:a(?:me|r)?|es)|borr(?:a(?:me|r)?|es)|cancela(?:me|r)?|complet(?:a(?:me|r)?|es)|marca(?:me)? como completad[ao]|reabre|reabrir|marca(?:me)? como pendiente|`+EDIT_VERB+String.raw`)\s+(?:en\s+)?(?:(?:el|la|mi|un|una)\s+)?(`+RECORD_NOUN+String.raw`)\b\s*`).exec(body);
    if(!m)return null;
    const op=/^(?:elimin|borr|cancela)/.test(m[1])?'delete':/^(?:complet|marca.*completad)/.test(m[1])?'complete':/^(?:reabr|marca.*pendiente)/.test(m[1])?'reopen':'edit';
    const target=['nota','lista'].includes(m[2])?'note':'event';
    let rest=text.slice(m[0].length).trim();
    const split=op==='edit'?splitEditText(rest):{selector:cleanSelector(rest),instructions:''};
    // "Renombra la actividad X a Y" y "reprograma la actividad X a las 3".
    if(op==='edit'&&!split.instructions&&/^(?:renombr|cambi|reprogram|muev|mover)/.test(m[1])) {
        const boundary=/\s+(?:a|por)\s+/.exec(normalized(split.selector));
        if(boundary) {
            const tail=split.selector.slice(boundary.index+boundary[0].length);
            if(/^(?:las?\s+\d|las?\s+(?:una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)|\d{1,2}:\d{2})\b/.test(normalized(tail))) {
                split.instructions='cambia la hora a '+tail;
                split.selector=split.selector.slice(0,boundary.index);
            } else if(/^(?:renombr)/.test(m[1])) {
                split.instructions='cambia el título a '+tail;
                split.selector=split.selector.slice(0,boundary.index);
            }
        }
    }
    return {kind:'mutation',op,target,...split};
}

// Propuesta: solo cambia campos reconocidos y deja en blanco los ambiguos para revisión.
// El servicio conserva id, versión, otros datos y obliga a confirmar.
export function applyJKRecordChanges(draft,instructions,now=new Date()){
    const text=String(instructions||'').trim(), q=normalized(text);
    if(!text)return {draft,recognized:false};
    if(/\bno\s+(?:(?:me|le|lo|la)\s+)?(?:cambies|modifiques|edites|pongas|renombres|muevas|reprogrames)\b/.test(q)){
        return {draft:{...draft,issues:['Detecté una instrucción negativa. No propuse cambios automáticamente; revisa la tarjeta.']},recognized:false};
    }
    const fields={...draft.fields}, issues=[];
    let recognized=false;
    const markers=/\b(?:cambi(?:a(?:le)?|e(?:s)?)|modific(?:a(?:le)?|ue(?:s)?)|edit(?:a|e(?:s)?)|pon(?:le|gas)|ponle|pon|que se llame|se llame|se llama|renombra|renombres)\s+(?:(?:le|su|el|la|de)\s+)*(?:(?:titulo|nombre)\s*(?:nuevo\s*)?(?:(?:a|por|como|sea)\s+)?)?/g;
    // Un nombre debe estar explícitamente propuesto. "Ponle programación" es válido.
    for(const m of q.matchAll(markers)){
        const from=m.index+m[0].length;
        const rest=text.slice(from);
        if(/^(?:la |el |su )?(?:hora|horario|fecha|descripcion|contenido|recordatorio)\b/.test(normalized(rest))||/^(?:a las?|para las?|para el|para manana|para hoy)\b/.test(normalized(rest)))continue;
        const implied=/^(?:cambi(?:a(?:le)?|e(?:s)?))\s+$/.test(m[0])&&/^a\s+/.test(normalized(rest));
        if(!/titulo|nombre|pon|llam|renombr/.test(m[0])&&!implied)continue;
        // No tomar "ponle el horario" como un título.
        let raw=implied?rest.replace(/^a\s+/i,''):rest;
        const stop=CHANGE_START.exec(normalized(raw));
        if(stop)raw=raw.slice(0,stop.index);
        raw=trimValue(raw.replace(/\s+y\s*$/i,''));
        if(raw&&!/^(?:hora|horario|fecha|descripcion|contenido|recordatorio)\b/.test(normalized(raw))){
            if(raw.length<=100){fields.title=raw;recognized=true;}
            else{fields.title='';issues.push('El nuevo título es demasiado largo.');recognized=true;}
            break;
        }
    }
    if(draft.target==='event'){
        const timeMarker=/\b(?:hora de inicio|horario|hora)\s+(?:(?:sea|a|para)\s+)?/.exec(q);
        const timeSource=timeMarker?text.slice(timeMarker.index+timeMarker[0].length):text;
        let time=timeMarker||/^(?:a las?|para las?|al mediodia|medianoche|\d{1,2}:\d{2})\b/.test(q)?parseJKTime(timeSource,now):{start:-1,value:'',issue:''};
        // Al separar "horario a las..." podemos haber retirado la preposición.
        if(timeMarker&&time.start<0){time=parseJKTime('a '+timeSource,now);if(time.start<0)time=parseJKTime('a las '+timeSource,now);}
        if(time.start>=0){
            fields.time=time.value;fields.allDay=false;recognized=true;
            if(time.issue)issues.push(time.issue);
        }
        // De 2 a 3: solo usar el período del horario anterior cuando la hora inicial coincide.
        if(time.start<0&&timeMarker){
            const pair=/\bde\s+(\d{1,2}|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\s+a\s+(\d{1,2}|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/.exec(normalized(timeSource));
            if(pair){const a=number(pair[1]),b=number(pair[2]),old=validTime(fields.time)?Number(fields.time.slice(0,2)):null;
                if(old!==null&&a>=1&&a<=12&&b>=1&&b<=12&&(old%12||12)===a&&a!==12&&b!==12){fields.time=pad(b+(old>=12?12:0))+':00';fields.allDay=false;}
                else{fields.time='';fields.allDay=false;issues.push('Confirma la nueva hora en la tarjeta.');}
                recognized=true;
            }
        }
        const dateMarker=/\b(?:fecha|dia)\s+(?:(?:sea|a|para)\s+)?/.exec(q);
        const date=dateMarker?parseJKDate(text.slice(dateMarker.index+dateMarker[0].length),now):(/^(?:para\s+)?(?:hoy|manana|pasado manana|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))\b/.test(q)?parseJKDate(text,now):null);
        if(date&&date.start>=0){fields.date=date.value;recognized=true;if(date.issue)issues.push(date.issue);}
        if(/^(?:todo el dia|sin hora)$/.test(q)){fields.allDay=true;fields.time='';fields.endTime='';recognized=true;}
        if(fields.endTime&&fields.time&&fields.endTime<=fields.time)issues.push('La hora final original ya no es posterior al inicio. Corrígela en la tarjeta.');
    }
    const contentKey=draft.target==='event'?'descripcion':'contenido';
    const bodyMarker=new RegExp('\\b(?:cambia(?:le)?|cambies|modifica(?:le)?|modifiques|pon(?:le|gas)|edita)\\s+(?:(?:su|el|la)\\s+)?'+contentKey+'\\s+(?:a|por|como|que diga)\\s+').exec(q);
    if(bodyMarker&&!(draft.target==='note'&&fields.type==='checklist')){
        let value=text.slice(bodyMarker.index+bodyMarker[0].length);
        const stop=CHANGE_START.exec(normalized(value));
        if(stop)value=value.slice(0,stop.index);
        const max=draft.target==='event'?1000:2000;
        if(value.trim().length<=max){fields[draft.target==='event'?'description':'content']=value.trim();recognized=true;}
        else{issues.push('El texto es demasiado largo. Revísalo en la tarjeta.');}
    }
    if(!recognized)issues.push('No identifiqué todos los cambios. Revisa y completa la tarjeta antes de confirmar.');
    return {draft:{...draft,fields,issues},recognized};
}

// Última barrera para órdenes que no encajan en ninguna operación registrada.
export function isJKAppRequest(input,assistantName=''){
    const q=normalized(commandText(input,assistantName));
    if(/^(?:recuerda que|acuerdate de que|que es|que significa|explicame que|como (?:puedo|se puede|funciona))\b/.test(q))return false;
    if(/^(?:hazlo|haz eso|cambialo|modificalo|eliminalo|borralo|guardalo|envialo|actualizalo|si hazlo|confirmo|confirmar|si confirmo)\b/.test(q))return true;
    const domain=/\b(?:agenda|actividad(?:es)?|eventos?|notas?|listas?|recordatorios?|citas?|reunion(?:es)?|tareas?|copias?(?: de seguridad| cifrad[ao]s?)|respaldos?|backup|cartas?|recuerdos?|deseos?|fechas especiales|apartado especial|persona especial|nuestro espacio|sincronizacion|ajustes|perfil|cuenta|almacenamiento|resumen diario|estudios|universidad|ciclo|cursos?|clases?|examen(?:es)?|notificacion(?:es)?)\b/;
    const action=/\b(?:edit\w*|modific\w*|cambi\w*|renombr\w*|reprogram\w*|muev\w*|elimin\w*|borr\w*|cancel\w*|complet\w*|reabr\w*|cre\w*|guard\w*|gener\w*|verific\w*|restaur\w*|import\w*|export\w*|agend\w*|registr\w*|agreg\w*|anot\w*|envi\w*|mand\w*|activ\w*|desactiv\w*|muestr\w*|consult\w*|revis\w*|ensena\w*|abre\w*|dime|haz\w*|pon\w*|lee\w*)\b/;
    return domain.test(q)&&action.test(q);
}

export function inferJKAction(input, now = new Date(), assistantName='') {
    const text=commandText(input,assistantName);
    const body=normalized(text);
    if(!body)return null;
    const prefix=m=>({0:m[0]});
    // Consultas de ayuda y memoria no son órdenes.
    if (/^(?:recuerda que|recuerda\s*:|acuerdate de que|como (?:puedo|se puede|funciona)|explicame como|que es|que significa)/.test(body)) return null;
    if(/^evita(?:me|r|s)?\s+/.test(body)&&/\b(?:actividad|evento|nota|lista|cita|reunion|tarea|recordatorio)\b/.test(body)) {
        return {kind:'message',text:'¿Quisiste decir editar en lugar de evitar? Si quieres cambiar el registro, dime «edita la actividad» o «edita la nota» y su nombre. No he cambiado nada.'};
    }
    if(/^no\s+(?:quiero que (?:me )?|necesito que (?:me )?|)(?:edites|modifiques|cambies|elimines|borres|canceles|guardes|crees|completes|reabras|agendes|programes)\b/.test(body)&&APP_WORD.test(body))return {kind:'message',text:'De acuerdo. No haré ese cambio.'};
    // Una mutación exige un registro identificado, nunca se infiere de una conversación.
    const mutation=parseMutation(text,body);
    if(mutation)return mutation;
    let m;
    
    m=new RegExp('^'+CREATE_VERB+String.raw`\s+(?:una\s+)?lista(?:\s+de)?\b\s*`).exec(body);
    if (m) return {kind:'draft',draft:makeNoteDraft(text,prefix(m),true)};
    m=new RegExp('^(?:'+CREATE_VERB+String.raw`\s+(?:una\s+)?nota\b|toma\s+nota|anotame)\s*[:,-]?\s*`).exec(body);
    if (m) return {kind:'draft',draft:makeNoteDraft(text,prefix(m))};
    m=/^(?:recuerdame|avisame|pon(?:me)?\s+(?:un\s+)?recordatorio|crea(?:me)?\s+(?:un\s+)?recordatorio)\b\s*(?:que\s+|de\s+|para\s+)?/.exec(body);
    if (m) return {kind:'draft',draft:makeEventDraft(text,prefix(m),true,now)};
    // "agenda" como sustantivo (agenda de mañana) no es una orden de creación.
    m=new RegExp(String.raw`^(?:agend(?:ame|ar|es)|program(?:ame|ar|es)|agenda(?=\s+(?:un|una))|programa(?=\s+(?:un|una))|`+CREATE_VERB+String.raw`\s+(?:un(?:a|o)?\s+)?(?:evento|actividad|cita|reunion|tarea))\b\s*[:,-]?\s*`).exec(body);
    if (m) {
        let draft=makeEventDraft(text,prefix(m),false,now);
        if (!draft.title) {
            const subject=/\b(evento|actividad|cita|reunion|tarea)\b/.exec(m[0]);
            // Solo una cita/reunión puede ser un título razonable por sí misma.
            if(subject && ['cita','reunion'].includes(subject[1])) draft.title=subject[1]==='reunion'?'Reunión':'Cita';
        }
        return {kind:'draft',draft};
    }

    // Consultas de notas: "por favor" no es un término de búsqueda.
    m=new RegExp('^'+READ_VERB+String.raw`\s+`+ARTICLE+String.raw`(?:notas?|listas?)\b\s*`).exec(body);
    if (m) {
        const rest=text.slice(m[0].length).replace(/^(?:de|sobre|titulada|llamada|con(?: el)? titulo|con)\s+/i,'').trim();
        const search=/^(?:que tengo|guardadas?|pendientes?|todas|completas?)$/i.test(rest)?'':rest;
        return {kind:'notes',search,details:/^(?:lee|leeme|leer|dime)/.test(body)||/\bnota\b/.test(m[0])};
    }
    if (/^(?:mis notas|todas mis notas|que notas tengo|cuales son mis notas|que notas he guardado|lista mis notas|mis notas pendientes)\b/.test(body)) {
        return {kind:'notes',search:''};
    }
    m=/^(?:que (?:dice|contiene|escribi en|hay en|tengo en)|cual es el contenido de)\s+(?:(?:la|mi)\s+)?(?:nota|lista)\s+(.*)$/.exec(body);
    if(m) return {kind:'notes',search:text.slice(text.length-m[1].length).trim(),details:true};

    // Consulta individual, incluida la forma invertida del dictado.
    // Se conserva el texto original; el servicio resuelve el título real.
    const individual=new RegExp('^'+READ_VERB+String.raw`\s+(?:(?:la|el|mi)\s+)?(?:actividad|evento|cita|recordatorio|tarea)\s+(.+)$`).exec(body);
    const inverted=/^(?:(?:la|el|mi)\s+)?(?:actividad|evento|cita|recordatorio|tarea)\s+(.+?)\s+(?:(?:me la|me lo|me)\s+)?(?:muestras|muestra|ensenas|ensena|consultas|consultame|dices)\b/.exec(body);
    const foundTitle=individual?.[1]||inverted?.[1];
    if(foundTitle&&!/^(?:para|de|del)\s+(?:hoy|manana|pasado manana|esta|el|\d)|^(?:hoy|manana|pendiente|pendientes|que tengo|de hoy|de manana|de la semana)$/.test(foundTitle)) {
        let selector=individual?text.slice(text.length-individual[1].length):text.slice(inverted.index+inverted[0].indexOf(inverted[1]),inverted.index+inverted[0].indexOf(inverted[1])+inverted[1].length);
        selector=selector.replace(/^(?:titulad[ao]|llamad[ao]|de nombre|de)\s+/i,'').trim();
        return {kind:'eventDetail',selector};
    }
    const date=parseJKDate(text,now);
    const readAgenda=new RegExp(String.raw`^(?:(?:dime|decir(?:me)?|digas)\s+(?:que|cuales)\s+(?:son\s+)?(?:(?:mis|las|los)\s+)?`+EVENT_WORD+String.raw`\b|(?:decir(?:me)?|dime|digas)\s+como (?:va|esta) mi agenda|`+READ_VERB+String.raw`\s+(?:lo que tengo|que tengo|`+ARTICLE+String.raw`(?:agenda|calendario|`+EVENT_WORD+String.raw`))\b|(?:mi\s+)?(?:agenda|calendario)\b|(?:mis\s+)?`+EVENT_WORD+String.raw`\s+(?:para|de|del|pendientes?|hoy|manana)|(?:que|cuales)\s+(?:son\s+)?(?:(?:mi|mis|las|los)\s+)?`+EVENT_WORD+String.raw`\b|que tengo (?:que hacer(?:\s+(?:hoy|manana|el|esta|para))?|programado|agendado|pendiente|para|hoy|manana|el|esta|en)|tengo (?:algo|algun|alguna)|como (?:esta|va) mi agenda|que hay en (?:mi|la) agenda)`);
    if (readAgenda.test(body) || /^que tengo$/.test(body)) {
        let start=date.value||localDate(now),end=date.value||localDate(addDays(now,6));
        const namedDay=/\b(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/.test(body);
        let label=namedDay&&date.value?date.value:date.value===localDate(now)?'hoy':date.value===localDate(addDays(now,1))?'mañana':date.value||'los próximos siete días';
        if (/\b(?:esta|proxima|siguiente) semana\b/.test(body)) {
            const monday=addDays(now,-((now.getDay()+6)%7)+(/\b(?:proxima|siguiente) semana\b/.test(body)?7:0));
            start=localDate(monday);end=localDate(addDays(monday,6));label='la semana del '+start;
        }
        if(!date.value&&!/\b(?:esta|proxima|siguiente) semana\b/.test(body)&&/\b(?:todos|todas)\b/.test(body)) {start='1900-01-01';end='2100-12-31';label='todas las fechas';}
        if(date.issue)return {kind:'message',text:date.issue};
        return {kind:'agenda',start,end,label,pendingOnly:/\bpendientes?\b/.test(body)};
    }
    // Una orden de aplicación no comprendida nunca llega al generador de conversación.
    // Evita que éste afirme que guardó, editó o consultó datos que no pudo verificar.
    if (/^(?:guardame|agregame|registrame|programame|agendame|borra|elimina|edita|modifica)\s+(?:eso|esto|lo anterior|lo que te dije|algo)\b/.test(body))return {kind:'message',text:'Dime qué nota o actividad quieres modificar o guardar. No he cambiado nada.'};
    if(APP_WORD.test(body) && (/^(?:la|el|mi|mis)\s+(?:actividad|evento|nota|lista|recordatorio|tarea)\b/.test(body)||/^(?:me\s+)?(?:necesito|quiero|puedes|podrias|haz|pon|muestra|dime|consulta|revisa|crea|guarda|agrega|registra|agenda|edita|modifica|cambia|elimina|borra|cancela|completa|reabre|marca|que|cuales|ver|leer|busca|ensen)/.test(body)
        || /\b(?:en mi agenda|en mis notas|mis actividades|mis eventos|mis recordatorios)\b/.test(body))) {
        return {kind:'message',text:'No entendí exactamente qué quieres consultar o cambiar en The Time. Dime si quieres ver, crear, editar o eliminar una nota o actividad. No he modificado nada.'};
    }
    return null;
}

export function reviseJKDraft(draft,input,now=new Date()) {
    const text=commandText(input),q=normalized(text);
    if (/^(?:cancela(?:r)?|no guardar|descarta(?:r)?|no lo guardes|dejalo|olvidalo|mejor no|ya no)(?:\s+(?:todo|el borrador|la operacion|la actividad|la nota|el deseo|el recuerdo|la fecha especial|eso))?[.!]?$/i.test(q)) return {cancelled:true};
    if (/^(?:si|confirmo|confirmar|guardalo|guardar|acepto|si guardalo)[.!]?$/i.test(q)) return {confirmation:true};
    if(draft.kind==='record') {
        if(draft.op!=='edit'||parseMutation(text,q))return null;
        if(!/^(?:ponle|pon(?:gas)?|cambia(?:le)?|cambies|modifica(?:le)?|modifiques|se llama|que se llame|renombra|(?:a|para) las? |para manana|para hoy|hoy|manana|todo el dia|sin hora)/.test(q))return null;
        const result=applyJKRecordChanges(draft,text,now);
        return result.recognized?{draft:result.draft}:null;
    }
    if(draft.kind==='academic'||draft.kind==='special'||draft.kind==='control'||draft.kind==='backup')return null;
    // No convertir una pregunta general en una modificación del borrador.
    if (!/^(?:se llama|que se llame|titulo|nombre|para manana|para hoy|hoy|manana|pasado manana|esta (?:noche|tarde|manana)|(?:el|este|proximo)\s+|domingo|lunes|martes|miercoles|jueves|viernes|sabado|\d|a\s+la|para\s+la|desde\s+la|al mediodia|medianoche|todo el dia|sin hora|con recordatorio|sin recordatorio|avisame|ponle|cambia|mejor)/.test(q)) return null;
    const next={...draft,issues:[]};
    let changed=false;
    if (draft.kind==='event') {
        const date=parseJKDate(text,now),time=parseJKTime(text),reminder=parseReminder(text,false);
        if (date.start>=0) {next.date=date.value;changed=true;if(date.issue)next.issues.push(date.issue);}
        if (time.start>=0) {next.time=time.value;next.allDay=false;changed=true;if(time.issue)next.issues.push(time.issue);}
        if (/^(?:todo el dia|sin hora)$/.test(q)) {next.allDay=true;next.time='';next.endTime='';changed=true;}
        if (reminder.start>=0) {next.reminderEnabled=reminder.enabled;next.reminderMinutes=reminder.value??0;changed=true;if(reminder.issue)next.issues.push(reminder.issue);}
    }
    const title=/^(?:(?:ponle|cambia(?:le)?)\s+(?:de\s+)?(?:el\s+)?(?:titulo|nombre)|se llama|que se llame|titulo|nombre)\s*:?\s+(.+)$/i.exec(q);
    if (title) {next.title=text.slice(text.length-title[1].length).trim().slice(0,100);changed=true;}
    return changed?{draft:next}:null;
}

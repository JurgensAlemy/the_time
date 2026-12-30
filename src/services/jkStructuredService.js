import {parseJKDate,parseJKTime} from './jkActionParser';
// Comprensión composicional local: identifica intención y campos sin generar texto
// ni ejecutar escrituras. El borrador se valida y confirma en las tarjetas existentes.
const norm = s => String(s??'').normalize('NFC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const clean = s => String(s??'').trim().replace(/^[\s,:;¿¡"«“]+|[\s,;.!?“”"»]+$/g,'').trim();
const tail = s => clean(String(s??'').replace(/(?:[\s,]+)(?:por favor|porfa|porfis|gracias|si puedes|si es posible)[\s,.!?]*$/i,''));
const lead = /^(?:(?:oye|mira|ya|hola|bueno|ok|a ver|este|una consulta|una pregunta|por favor|porfa|quisiera que|me gustaria que|me gustaria|quiero que|quiero|necesito que|necesito|podrias|puedes|me podrias|me puedes)\b[\s,¿¡]*)+/;
function command(input,name='') {
 let raw=String(input??'').normalize('NFC').trim().replace(/^[¿¡\s]+/,'');
 if(name){const n=norm(name), q=norm(raw);if(q.startsWith(n)&&/^[\s,!:]/.test(q.slice(n.length)))raw=raw.slice(n.length).replace(/^[\s,!:]+/,'');}
 const m=lead.exec(norm(raw));return m?raw.slice(m[0].length):raw;
}
const negative=/^(?:no\b|nunca\b|jamas\b|si\b|imagina\b|supongamos\b|como\b|que pasaria\b|deberia\b|crees que\b|me recomiendas\b|me aconsejas\b)/;
const pendingText='Hay un borrador pendiente. Confírmalo o cancélalo antes de preparar otro.';
const msg=text=>({kind:'action',action:{text}});
const categoryMap={
 personal:'personal',personales:'personal',universidad:'university',universitaria:'university',universitario:'university',estudios:'university',academica:'university',academico:'university',trabajo:'work',laboral:'work',ideas:'ideas',idea:'ideas',otra:'other',otro:'other',otros:'other',otras:'other',
};
const types={texto:'text',normal:'text',nota:'text','texto libre':'text',lista:'checklist',checklist:'checklist','lista de verificacion':'checklist','lista verificacion':'checklist','lista comprobacion':'checklist','lista de tareas':'checklist','lista de compras':'checklist','lista de comprobacion':'checklist'};
const fields=[
 ['title',String.raw`(?:(?:quiero|quisiera|me gustaria) que |la cual |el cual |que )?(?:se llam(?:e|a)|pase a llamarse|se pase a llamar|tenga (?:de|como) titulo|titulad[ao]|llamad[ao]|con (?:el )?titulo(?: de)?|de titulo|titulo(?: de)?|nombre(?: de)?)`],
 ['content',String.raw`(?:(?:dentro de (?:la nota|la lista|ella|ello)|en (?:la nota|la lista|ella|ello))\s+(?:quiero que |quisiera que |me gustaria que )?(?:me |le )?(?:coloqu\w*|coloc\w*|pong\w*|pon\w*|escrib\w*|agreg\w*|anot\w*|incluy\w*|con lo que es)|(?:con (?:el |un )?)?(?:contenido|texto)(?: (?:que diga|que sea|de|es))?|que (?:diga|contenga|incluya|tenga)|(?:quiero que |quisiera que )?(?:me |le )?(?:coloqu\w*|pong\w*|escrib\w*|agreg\w*|incluy\w*) (?:dentro|en ella))`],
 ['type',String.raw`(?:(?:(?:que sea|quiero que sea|quisiera que sea) )?(?:de |del |con el )?tipo(?: de nota)?(?: que sea| sea| es| de)?|en formato|como tipo|formato)`],
 ['description',String.raw`(?:(?:con (?:la |una )?)?descripcion(?: (?:que diga|que sea|de|es))?|que describa)`],
 ['date',String.raw`(?:(?:con |para )?(?:la )?fecha(?: de| sea| es)?)`],
 ['endTime',String.raw`(?:(?:con )?(?:la )?hora (?:de fin|final)(?: sea| es)?)`],
 ['time',String.raw`(?:(?:con )?(?:la )?hora(?: (?:de |e )?inicio| inicial)?(?: sea| es)?)`],
 ['category',String.raw`(?:(?:(?:que sea|quiero que este|quisiera que este) )?(?:en |de |con |dentro de )?(?:la )?categoria(?: de| que sea| sea| es)?|clasificad[ao] (?:en|como))`],
];
const connector=/(?:[\s,;]+)(?:y|ademas|tambien|luego|despues)(?:\s+(?:quiero que|quisiera que|me gustaria que|que|me|le))*\s*$/;
function maskQuotes(raw) {
 // Preserve offsets, but do not interpret field markers inside quoted values.
 return norm(raw).replace(/"[^"]*"|«[^»]*»|“[^”]*”/g,m=>'\u0001'.repeat(m.length));
}
const markerCache=new Map();
function splitFields(raw,allowed=['title','content','type','category']) {
 const key=allowed.join(',');
 if(!markerCache.has(key))markerCache.set(key,new RegExp('(?:^|[\\s,;])(?:'+fields.filter(([k])=>allowed.includes(k)).map(([key,source])=>'(?<'+key+'>'+source+')').join('|')+')(?=[\\s,:;=]|$)[\\s,:;=]*','g'));
 const fieldMarker=markerCache.get(key);
 const q=maskQuotes(raw);
 const hits=[...q.matchAll(fieldMarker)].map(m=>({key:fields.find(([k])=>m.groups[k])?.[0],start:m.index,end:m.index+m[0].length}));
 const values={},duplicates=[];
 for(let i=0;i<hits.length;i++){
  const h=hits[i], end=hits[i+1]?.start??raw.length;
  let v=raw.slice(h.end,end);
  if(i+1<hits.length){const link=connector.exec(norm(v));if(link)v=v.slice(0,link.index);}
  v=tail(v);
  if(/^(?:y|que|de|a|con)$/i.test(v))v='';
  if(Object.hasOwn(values,h.key))duplicates.push(h.key);
  values[h.key]=v;
 }
 return {values,duplicates,prefix:tail(raw.slice(0,hits[0]?.start??raw.length))};
}
const checkItems=s=>s.split(/[,;\n]|\s+y\s+/i).map(x=>clean(x)).filter(Boolean).join('\n');
const labels={title:'título',content:'contenido',type:'tipo',category:'categoría',date:'fecha',time:'hora',endTime:'hora final',description:'descripción'};
function applyNoteFields(base,values,duplicates=[]){
 if(duplicates.length)return msg('Mencionaste más de un '+labels[duplicates[0]]+'. ¿Cuál quieres usar? No guardé nada.');
 const draft={...base,issues:[]};
 for(const key of ['title','content'])if(Object.hasOwn(values,key))draft[key]=values[key];
 if(Object.hasOwn(values,'type')){
  const value=Object.hasOwn(types,norm(values.type))?types[norm(values.type)]:null;
  if(!value)return msg('No reconocí el tipo de nota «'+values.type+'». ¿La quieres de texto o como lista de verificación? No guardé nada.');
  draft.type=value;
 }
 if(Object.hasOwn(values,'category')){
  const value=Object.hasOwn(categoryMap,norm(values.category))?categoryMap[norm(values.category)]:null;
  if(!value)return msg('No reconocí la categoría «'+values.category+'». Las opciones son Personal, Universidad, Trabajo, Ideas y Otros. No guardé nada.');
  draft.category=value;
 }
 if(draft.type==='checklist')draft.content=checkItems(draft.content);
 if(draft.title.length>100||draft.content.length>2000||draft.type==='checklist'&&draft.content.split('\n').filter(Boolean).length>30)return msg('La nota supera un límite de la tarjeta (100 caracteres de título, 2000 de contenido o 30 elementos). Ajusta los datos; no guardé nada.');
 // An incomplete draft is editable and cannot be stored by executeJKDraft.
 const missing=[!draft.title?'el título':'',!draft.content?'el contenido':''].filter(Boolean);
 const details=missing.length?'Me falta '+missing.join(' y ')+'. Puedes decírmelo o completarlo en la tarjeta.':
  'Preparé '+(draft.type==='checklist'?'la lista':'la nota')+' «'+draft.title+'». Revisa la tarjeta y confirma si está bien.';
 return {kind:'action',action:{text:details,draft}};
}

const eventFields=['title','description','date','time','endTime','category'];
function applyEventFields(base,values,duplicates,now){
 if(duplicates.length)return msg('Mencionaste más de un campo de '+labels[duplicates[0]]+'. ¿Cuál quieres usar? No guardé nada.');
 const draft={...base,issues:[]};
 if(Object.hasOwn(values,'title'))draft.title=values.title;
 if(Object.hasOwn(values,'description'))draft.description=values.description;
 if(Object.hasOwn(values,'category')){
  const category=categoryMap[norm(values.category)];
  if(!['personal','university','work','other'].includes(category))return msg('¿Qué categoría de Agenda quieres usar: Personal, Universidad, Trabajo u Otros? No guardé nada.');
  draft.category=category;
 }
 if(Object.hasOwn(values,'date')){
  const d=parseJKDate(values.date,now);
  draft.date=d.value||'';if(!d.value)draft.issues.push(d.issue||'Indica una fecha válida.');
 }
 if(Object.hasOwn(values,'time')){
  if(/^(?:todo el dia|sin hora)$/.test(norm(values.time))){draft.allDay=true;draft.time='';draft.endTime='';}
  else {const t=parseJKTime('a las '+values.time);draft.allDay=false;draft.time=t.value||'';if(!t.value)draft.issues.push(t.issue||'Indica una hora exacta.');}
 }
 if(Object.hasOwn(values,'endTime')){
  if(draft.allDay)return msg('Una actividad de todo el día no puede tener una hora final. Aclárame el horario.');
  const t=parseJKTime('a las '+values.endTime);draft.endTime=t.value||'';if(!t.value)return msg(t.issue||'Indica una hora final válida. No preparé un horario incompleto.');
 }
 if(draft.title.length>100||draft.description.length>1000)return msg('El título o descripción supera el límite de la tarjeta. No guardé nada.');
 if(draft.time&&draft.endTime&&draft.endTime<=draft.time)draft.issues.push('La hora final debe ser posterior a la inicial.');
 const missing=[!draft.title?'el título':'',!draft.date?'la fecha':'',!draft.allDay&&!draft.time?'la hora':''].filter(Boolean);
 return {kind:'action',action:{draft,text:missing.length?'Me falta '+missing.join(', ')+'. Completa los datos en la tarjeta.':draft.issues.length?draft.issues.join(' ')+' Revisa la tarjeta.':'Preparé la actividad «'+draft.title+'». Revisa los datos y confirma.'}};
}

export function capabilityQuestion(input,name=''){
 const q=norm(command(input,name)).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 return /^(?:que (?:puedes hacer|funciones (?:tienes|puedes realizar|puedes hacer|manejas|controlas)|puedes controlar|puedes manejar|cosas puedes hacer|acciones puedes realizar)|en que me puedes ayudar|como me puedes ayudar|cuales son tus funciones)(?: (?:dentro de|en|de|para) (?:the time|that time|time|data time|datatime|detime|de time|la time|la app|la aplicacion|esta aplicacion|esta app))?$/.test(q);
}
export const JK_CAPABILITY_GUIDE='Puedo consultar y gestionar notas y agenda, cambiar mi nombre y color, ajustar The Time, consultar y gestionar ciclos, cursos, horarios nuevos y actividades académicas. También puedo preparar recuerdos, deseos, fechas especiales y cartas en Mi espacio y Nuestro espacio, abrir pantallas e iniciar el flujo de copias de seguridad. Los cambios requieren revisión y confirmación. Las fotos, el PDF, las cartas recibidas y algunas operaciones complejas se gestionan en sus pantallas.';
export function recognizeJKStructured(input,{pending=null,assistantName='',now=new Date()}={}){
 const raw=command(input,assistantName),q=norm(raw);
 if(!raw||negative.test(q))return null;
 if(capabilityQuestion(input,assistantName))return msg(JK_CAPABILITY_GUIDE);
 // Assistant's own name: not the user's name, a contact, or a record name.
 const named=/^(?:(?:ahora|de ahora en adelante|a partir de ahora)\s+)?(?:te\s+(?:(?:pases?|pasaras?)\s+a\s+llamar|llames?|llamaras|pongas? (?:de|como) nombre)|(?:tu (?:nuevo )?nombre)\s+(?:sea|es)|(?:cambi\w*|pon\w*)\s+tu\s+nombre\s+(?:a|por|como))\s*[:=]?\s*/.exec(q);
 if(named){
  if(pending)return msg(pendingText);
  const value=tail(raw.slice(named[0].length)).replace(/^(?:a|como)\s+/i,'');
  if(!/^[\p{L}][\p{L}\p{M} -]{0,23}$/u.test(value)||/\b(?:y que|y cambia|y luego|y pon|por favor|ahora)\b/.test(norm(value)))return msg('¿Qué nombre quieres que use? Dímelo sin añadir otra operación.');
  return {kind:'assistantName',value};
 }
 // Only an explicit creation verb; do not turn general discussions into writes.
 const create=/^(?:me\s+)?(?:cre\w*|agreg\w*|registr\w*|guard\w*|anot\w*|hac\w*|haz)\s+(?:me\s+)?(?:(?:una|un|la|el|nueva|nuevo)\s+){0,2}(nota|lista(?: de (?:verificacion|tareas|compras))?)\b\s*/.exec(q);
 if(create){
  if(create[1]==='lista'&&/^de deseos\b/.test(q.slice(create[0].length)))return null;
  if(/(?:[,;]|\by)\s+(?:luego\s+|tambien\s+|ademas\s+)?(?:borra|elimina|mueve|cambia|crea|agrega)\s+(?:mi|mis|la|el|otra|otro|una|un)\s+(?:nota|actividad|evento|cita|lista|agenda)\b/.test(maskQuotes(raw)))return msg('Hay más de una operación en la petición. Preparemos una a la vez para no mezclar sus datos. No guardé nada.');
  if(pending)return msg(pendingText);
  let body=raw.slice(create[0].length);
  if(create[1]==='lista de compras'&&/^con\s+/i.test(body))body='título Compras, contenido '+body.replace(/^con\s+/i,'');
  if(/^(?:con|que)\s+/i.test(body)&&!fields.some(([,rx])=>new RegExp('^'+rx,'i').test(norm(body)))&&create[1].startsWith('lista'))body='contenido '+body.replace(/^(?:con|que)\s+/i,'');
  const {values,duplicates,prefix}=splitFields(body);
  const base={kind:'note',title:'',content:'',type:create[1].startsWith('lista')?'checklist':'text',category:'personal',issues:[]};
  // "nota de compras con pan..." and "lista compras con pan..." are compact forms.
  if(prefix&&!Object.hasOwn(values,'title')){
   const plain=prefix.replace(/^de\s+/i,'');
   const compact=/\s+con\s+/.exec(norm(plain));
   if(compact&&!Object.hasOwn(values,'content')){
    values.title=tail(plain.slice(0,compact.index));values.content=tail(plain.slice(compact.index+compact[0].length));
   }else if(!/^(?:la cual|que|con|y)\b/.test(norm(plain)))values.title=plain;
  }
  return applyNoteFields(base,values,duplicates);
 }
 // Structured agenda creation. Ordinary free-form event commands still use
 // the existing parser; only fully delimited fields are handled here.
 const eventCreate=/^(?:me\s+)?(?:cre\w*|agreg\w*|registr\w*|agend\w*|program\w*)\s+(?:(?:una|un|la|el|nueva|nuevo)\s+){0,2}(?:actividad|evento|cita)\b\s*/.exec(q);
 if(eventCreate&&!/^(?:academica|academico|de la universidad|compartida|compartido)\b/.test(q.slice(eventCreate[0].length))&&(/\b(?:fecha|hora|categoria|descripcion)\b/.test(q)||!q.slice(eventCreate[0].length).trim())){
  if(pending)return msg(pendingText);
  const body=raw.slice(eventCreate[0].length);
  if(/\b(?:recordatorio|aviso|repeticion|ubicacion|prioridad)\s*[:=]/.test(norm(body)))return msg('Este borrador tiene campos adicionales. Completa el recordatorio, ubicación o repetición desde Agenda para no perder datos.');
  const {values,duplicates,prefix}=splitFields(body,eventFields);
  if(!Object.hasOwn(values,'title')&&prefix)values.title=prefix;
  return applyEventFields({kind:'event',title:'',description:'',date:'',time:'',endTime:'',allDay:false,category:'personal',reminderEnabled:false,reminderMinutes:0,issues:[]},values,duplicates,now);
 }
 // Edit individual fields of the existing new-note card, without saving it.
 if(pending?.kind==='note'){
  const revision=/^(?:(?:ahora|mejor)\s+)?(?:(?:pon\w*|cambi\w*|modific\w*|actualiz\w*|corrig\w*)\s+(?:me\s+|le\s+)?(?:el |la |su )?)?(?:titulo|nombre|contenido|texto|tipo|categoria)\b/.test(q);
  if(revision){
   const {values,duplicates}=splitFields(raw);
   if(Object.keys(values).length){
    // Remove an instruction's explicit connector, not words from the middle.
    for(const k of Object.keys(values))values[k]=values[k].replace(/^(?:a|por|como)\s+/i,'');
    return applyNoteFields(pending,values,duplicates);
   }
  }
 }
 return null;
}

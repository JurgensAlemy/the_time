// Contrato local: descripción y esquema son la única autoridad del planificador.
// No contiene código ejecutable ni acceso a identificadores internos.
const def=(label,fields,required,ops=['list','create','edit','delete'])=>({label,fields,required,ops});
export const resources={
 note:def('nota',{title:'Título',content:'Contenido',type:['text','checklist'],category:['personal','university','work','ideas','other']},['title','content'],['create','edit','delete']),
 event:def('actividad de agenda',{title:'Título',date:'Fecha',time:'Inicio',endTime:'Fin',description:'Descripción',category:['personal','university','work','other'],allDay:['true','false']},['title','date'],['create','edit','delete','complete','reopen']),
 moment:def('recuerdo local',{title:'Título',description:'Descripción',date:'Fecha'},['title','date']),
 wish:def('deseo local',{title:'Título',description:'Descripción',targetDate:'Fecha objetivo',category:['travel','date','shopping','experience','other']},['title'],['list','create','edit','delete','complete','reopen']),
 specialDate:def('fecha especial local',{title:'Título',description:'Descripción',date:'Fecha',category:['anniversary','birthday','romantic','celebration','other'],annual:['true','false']},['title','date']),
 letter:def('carta local',{title:'Título',content:'Contenido',sender:'Remitente',recipient:'Destinatario',templateId:['romantic','classic','lavender','nature','night','minimal'],openDate:'Fecha de apertura'},['title','content','sender','recipient'],['list','create','edit','delete']),
 sharedMoment:def('recuerdo compartido',{title:'Título',description:'Descripción',date:'Fecha'},['title','date']),
 sharedWish:def('deseo compartido',{title:'Título',description:'Descripción',targetDate:'Fecha objetivo',category:['travel','date','shopping','experience','other']},['title'],['list','create','edit','delete','complete','reopen']),
 sharedDate:def('fecha especial compartida',{title:'Título',description:'Descripción',date:'Fecha',category:['anniversary','birthday','romantic','celebration','other'],annual:['true','false']},['title','date']),
 sharedLetter:def('carta compartida',{title:'Título',content:'Contenido',sender:'Remitente',recipient:'Destinatario',templateId:['romantic','classic','lavender','nature','night','minimal'],openDate:'Fecha de apertura'},['title','content','sender','recipient'],['list','create','edit','delete','send']),
 cycle:def('ciclo académico',{name:'Nombre',startDate:'Inicio del ciclo',endDate:'Fin del ciclo',description:'Descripción',active:['true','false']},['name','startDate','endDate'],['list','create','edit','activate']),
 course:def('curso del ciclo activo',{name:'Nombre',teacher:'Docente',credits:'Créditos',description:'Descripción',color:'Color hexadecimal'},['name'],['list','create','edit']),
 schedule:def('horario de clase',{course:'Curso exacto',day:['domingo','lunes','martes','miercoles','jueves','viernes','sabado'],startTime:'Inicio',endTime:'Fin',room:'Aula',modality:['presential','virtual'],classType:['theory','practice']},['course','day','startTime','endTime'],['list','create','edit','delete']),
 academic:def('actividad académica',{title:'Título',course:'Curso exacto',dueDate:'Fecha de entrega',dueTime:'Hora de entrega',description:'Descripción',type:['task','assignment','project','exam']},['title','course','dueDate','type'],['list','create','edit','delete','complete','reopen']),
};
export const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const names={title:'Título',content:'Contenido',type:'Tipo',category:'Categoría',date:'Fecha',targetDate:'Fecha objetivo',description:'Descripción',name:'Nombre',startDate:'Fecha inicial',endDate:'Fecha final',time:'Hora inicial',endTime:'Hora final',allDay:'Todo el día',annual:'Repetir anualmente',active:'Activar',sender:'Remitente',recipient:'Destinatario',templateId:'Papel y sobre',openDate:'Fecha de apertura',course:'Curso',teacher:'Docente',credits:'Créditos',color:'Color',day:'Día',room:'Aula',modality:'Modalidad',classType:'Tipo de clase',startTime:'Hora de inicio',dueDate:'Fecha de entrega',dueTime:'Hora de entrega'};
export const display={text:'Texto',checklist:'Lista de verificación',personal:'Personal',university:'Universidad',work:'Trabajo',ideas:'Ideas',other:'Otros',travel:'Viaje',date:'Cita',shopping:'Compras',experience:'Experiencia',anniversary:'Aniversario',birthday:'Cumpleaños',romantic:'Romántica',celebration:'Celebración',classic:'Clásica',lavender:'Lavanda',nature:'Naturaleza',night:'Medianoche',minimal:'Minimalista',true:'Sí',false:'No',presential:'Presencial',virtual:'Virtual',hybrid:'Híbrida',theory:'Teoría',practice:'Práctica',laboratory:'Laboratorio',task:'Tarea',assignment:'Trabajo',project:'Proyecto',exam:'Examen'};
// El verbo rector determina la operación; los participios y el contenido de
// los campos no son instrucciones. Ej.: "muéstrame los recuerdos guardados".
const lead=/^(?:(?:oye|mira|ya|hola|bueno|ok|a ver|este|una consulta|una pregunta|por favor|porfa|quisiera que|quisiera|me gustaria que|me gustaria|quiero que|quiero|necesito que|necesito|puedes|podrias|me puedes|me podrias|me) )*/;
const verbs={
 list:/^(?:muestra(?:me)?|muestrame|dime|consulta(?:me|r)?|ver|veo|revisa(?:me)?|lista(?:me)?|lee(?:me|r)?|cuales?|cuant[ao]s?|que (?!es |significa |pasaria |puedo hacer ))\b/,
 create:/^(?:crea(?:me|r)?|crees|creeis|cree|creo|agend\w*|program\w*|registr\w*|agreg\w*|anot\w*|guarda(?:me|r|s|n)?|guardes)\b/,
 edit:/^(?:edit\w*|modific\w*|actualiz\w*|cambi\w*|renombr\w*|muev\w*|mov\w*|pas(?:a|ame|ala|alo|ar|es|e)|reprogram\w*|traslad\w*|pospon\w*)\b/,
 delete:/^(?:elimin\w*|borr\w*)\b/,
 complete:/^(?:complet\w*|marca(?:me|r)? como completad[ao])\b/,
 reopen:/^(?:reabr\w*|reabre\w*|marca(?:me|r)? como pendiente)\b/,
 activate:/^(?:activ\w*)\b/,
 send:/^(?:envi\w*|manda(?:me|r|s|n)?|mandes)\b/
};
const refuse=/\b(?:no (?:crees|crea|borres|borra|elimina|cambies|cambia|envies|envia|modifiques|quiero|necesito|deseo)|como (?:creo|crear|puedo crear|funciona)|si (?:creara|creo)|imagina|supongamos|me recomiendas|me aconsejas)\b/;
export function intentFor(text){
 const q=norm(text), head=q.replace(lead,'');
 if(!head||refuse.test(head.split(/\b(?:titulo|contenido|descripcion|categoria)\b/)[0])||/^(?:no |si |como |creo que |crees que |que (?:es|significa|pasaria)\b)/.test(head))return '';
 for(const [op,rx] of Object.entries(verbs))if(rx.test(head))return op;
 // Petición con sujeto antes del verbo: "que la reunión pase a llamarse".
 if(/^(?:la|el|mi|mis|esa|ese)\b/.test(head)&&/\b(?:pase a llamarse|se pase a llamar|se llame|cambi\w*|muev\w*|renombr\w*|edite|modifique)\b/.test(head)&&/\b(?:quiero|quisiera|me gustaria|necesito)\b/.test(q))return 'edit';
 return '';
}
export function candidates(text,scope={}){
 const q=norm(text), op=intentFor(q);
 if(!op)return [];
 const shared=/\b(?:nuestro espacio|espacio compartido|compartid[ao]s?|a mi pareja|a mi persona especial)\b/.test(q);
 const local=/\b(?:mi espacio|espacio local|offline|privad[ao]s?)\b/.test(q);
 if(shared&&local)return [];
 // Identifica el recurso en la cabecera, antes del contenido de campos.
 const head=q.split(/\b(?:con (?:el )?titulo|con (?:el )?nombre|con (?:el )?contenido|con (?:la )?descripcion|titulo|contenido|descripcion|categoria|remitente|destinatario)\b/)[0];
 const shapes=[
  ['academic',/\b(?:actividad(?:es)? academica(?:s)?|tarea(?:s)? academica(?:s)?|proyecto(?:s)? academico(?:s)?|entrega(?:s)? academica(?:s)?|examen(?:es)?|tarea(?:s)?)\b/],
  ['schedule',/\b(?:horario(?:s)?(?: de clase(?:s)?)?|clase(?:s)?)\b/],
  ['course',/\b(?:curso(?:s)?|materia(?:s)?|asignatura(?:s)?)\b/],
  ['cycle',/\b(?:ciclo(?:s)?)\b/],
  [shared?'sharedDate':'specialDate',/\bfecha(?:s)? especial(?:es)?\b/],
  [shared?'sharedMoment':'moment',/\b(?:recuerdo(?:s)?|momento(?:s)?)\b/],
  [shared?'sharedWish':'wish',/\bdeseo(?:s)?\b/],
  [shared?'sharedLetter':'letter',/\bcarta(?:s)?\b/],
  ['note',/\b(?:nota(?:s)?|apunte(?:s)?|lista de (?:verificacion|compras))\b/],
  ['event',/\b(?:agenda|actividad(?:es)?|evento(?:s)?|cita(?:s)?|reunion(?:es)?|recordatorio(?:s)?)\b/]
 ];
 const find=(v)=>shapes.map(([k,rx],i)=>({k,i,m:rx.exec(v)})).filter(x=>x.m&&(!shared||x.k.startsWith('shared'))).sort((a,b)=>a.m.index-b.m.index||a.i-b.i)[0]?.k;
 // Para "cambia el nombre del deseo..." el nombre no es un delimitador.
 let key=find(head)||find(q);
 if(!key&&op==='edit'&&scope.allowApp&&scope.recordScope&&/\b(?:esa|ese|esta|este|la segunda|el segundo|la primera|el primero|la ultima|el ultimo)\b/.test(q)&&!/\b(?:color|asistente|nombre de la app|tema)\b/.test(q))key=scope.recordScope;
 if(!key||!resources[key])return [];
 // Las consultas de notas/agenda tienen rutas existentes con filtros y detalles.
 if(op==='list'&&['note','event','course','schedule','academic'].includes(key))return [];
 if(op==='list'&&key==='cycle'&&!/\bciclos\b/.test(q))return [];
 if(op==='list'&&key==='wish'&&/\b(?:pendientes?|completad[ao]s?|cumplid[ao]s?)\b/.test(q))return [];
 // Evitar que una consulta general sobre un curso/carta se trate como registros.
 if(op==='list'&&!scope.allowApp&&!shared&&!local&&!/\b(?:mi|mis|tengo|tenemos|guardad\w*|registrad\w*|ciclo activo)\b/.test(q))return [];
 return [key];
}
export function operationOptions(text,keys){
 const op=intentFor(text);
 return keys.filter(k=>resources[k].ops.includes(op)).map(k=>k+'.'+op);
}
const literal=s=>JSON.stringify(s);
export function grammarFor(tools){
 const n=['clarify',...tools].map(t=>literal(literal(t))).join(' | ');
 return 'root ::= "{" ws "\\"tool\\"" ws ":" ws tool ws "," ws "\\"args\\"" ws ":" ws args ws "}" ws\n'+
  'tool ::= '+n+'\nargs ::= "{" ws (pair (ws "," ws pair)*)? ws "}"\npair ::= string ws ":" ws string\n'+
  'string ::= "\\"" ([^"\\\\\\x00-\\x1F] | "\\\\" (["\\\\/bfnrt] | "u" [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F]))* "\\""\nws ::= [ \\t\\n\\r]*';
}
export function makePlanRequest(text,tools){
 const system='Extrae una sola operación de The Time. Solo JSON {"tool":"...","args":{...}}. Usa exactamente los campos indicados. Valores string; fechas y horas copia literal, nombres sin instrucciones, texto literal. En edición/delete/complete/reopen/activate, selector=título o nombre anterior exacto, otros campos solo cambios. No inventes datos ni IDs; falta dato: omite campo. Si no hay orden clara: clarify. Herramientas:\n'+tools.map(t=>{
   const [k,o]=t.split('.'),r=resources[k];
   return t+' ('+r.label+'): '+(o==='list'?'sin campos':(o==='create'||o==='send'?'':'selector; ')+Object.entries(r.fields).map(([f,v])=>f+(Array.isArray(v)?'='+v.join('/'):'='+v)).join(', '));
 }).join('\n');
 const safe=String(text).replace(/<\|[^>]*\|>|<\/?think>/gi,'').slice(0,1500);
 return '<|im_start|>system\n'+system+'<|im_end|>\n<|im_start|>user\n'+safe+'<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n';
}
export function validatePlan(plan,tools){
 if(!plan||typeof plan!=='object'||Array.isArray(plan)||Object.keys(plan).some(k=>!['tool','args'].includes(k))||!plan.args||typeof plan.args!=='object'||Array.isArray(plan.args))throw new Error('Plan inválido.');
 if(plan.tool==='clarify')return null;
 if(!tools.includes(plan.tool))throw new Error('Operación fuera del catálogo.');
 const [resource,op]=plan.tool.split('.'),spec=resources[resource],args={};
 for(const [key,value] of Object.entries(plan.args)){
    if((key!=='selector'||['create','send','list'].includes(op))&&!Object.hasOwn(spec.fields,key))throw new Error('Campo no admitido: '+key);
    if(typeof value!=='string'||value.length>3000)throw new Error('Valor inválido.');
    if(Array.isArray(spec.fields[key])&&!spec.fields[key].includes(value))throw new Error('Valor no admitido para '+key);
    args[key]=value.trim();
 }
 if(op==='list'&&Object.keys(args).length)throw new Error('Consulta con campos no admitidos.');
 if(['delete','complete','reopen','activate'].includes(op)&&Object.keys(args).some(k=>k!=='selector'))throw new Error('No mezcles operaciones.');
 if(op==='edit'&&!Object.keys(args).some(k=>k!=='selector'))throw new Error('Faltan cambios.');
 return {resource,op,args};
}

// Ruta rápida independiente del orden de campos. Acepta delimitadores de voz
// (espacios, sin comas) y conserva los valores originales. Si no encaja,
// devuelve null: el planificador semántico decide, no se mutila el título.
const labelPatterns={
 title:'(?:con (?:el )?titulo(?: de)?|titulo(?: de)?|que se llame|la cual se llame|el cual se llame|llamad[oa]|titulad[oa])',
 name:'(?:con (?:el )?(?:nombre|titulo)(?: de)?|nombre(?: de)?|titulo(?: de)?|que se llame|llamad[oa])',
 description:'(?:con (?:la )?descripcion|descripcion|que describa)',
 content:'(?:con (?:el )?contenido|contenido|dentro de (?:ella|ello|la carta|la nota) (?:quiero que )?(?:le )?(?:coloqu\\w*|pong\\w*|escrib\\w*)|que diga)',
 type:'(?:tipo(?: de nota| de actividad)?|formato)',
 category:'(?:categoria|clasificad[oa] en)',
 date:'(?:fecha(?: del recuerdo| especial)?|para el dia)',
 targetDate:'(?:fecha objetivo|fecha limite|fecha)',
 openDate:'(?:fecha de apertura|abrir el|que se abra el)',
 startDate:'(?:fecha de inicio|fecha inicial|inicio del ciclo|empieza el|comienza el)',
 endDate:'(?:fecha de fin|fecha final|fin del ciclo|termina el)',
 time:'(?:hora (?:de |e )?inicio|hora inicial|hora(?! (?:final|de fin)))',
 endTime:'(?:hora final|hora de fin|hasta las)',
 startTime:'(?:hora (?:de |e )?inicio|hora inicial|hora(?! (?:final|de fin)))',
 dueDate:'(?:fecha de entrega|fecha)',
 dueTime:'(?:hora de entrega|hora)',
 course:'(?:curso|asignatura)',
 teacher:'(?:profesor|docente)',
 credits:'(?:creditos)',
 color:'(?:color)',
 day:'(?:dia)',
 room:'(?:aula|salon)',
 modality:'(?:modalidad)',
 classType:'(?:tipo de clase)',
 sender:'(?:remitente|de parte de)',
 recipient:'(?:destinatario|para quien)',
 templateId:'(?:estilo|papel|sobre|plantilla)',
 annual:'(?:repetir anualmente|anual)',
 active:'(?:activo|activar)',
 allDay:'(?:todo el dia)'
};
const valueAliases={
 texto:'text',lista:'checklist','lista verificacion':'checklist','lista de verificacion':'checklist',checklist:'checklist',personal:'personal',universidad:'university',trabajo:'work',ideas:'ideas',otros:'other',otro:'other',
 viaje:'travel',cita:'date',compras:'shopping',experiencia:'experience',aniversario:'anniversary',cumpleanos:'birthday',romantica:'romantic',romantico:'romantic',celebracion:'celebration',
 clasica:'classic',lavanda:'lavender',naturaleza:'nature',medianoche:'night',minimalista:'minimal',si:'true',no:'false',verdadero:'true',falso:'false',
 presencial:'presential',virtual:'virtual',teoria:'theory',practica:'practice',tarea:'task',proyecto:'project',examen:'exam'
};
const cleanValue=s=>String(s??'').trim()
 .replace(/(?:[\s,;]+)(?:y|ademas|tambien)(?:\s+(?:quiero que|me gustaria que|que|me|le))*\s*$/i,'')
 .replace(/[\s,;]+(?:por favor|porfa|gracias)\s*[.?!]*$/i,'')
 .replace(/^[\s,;:"«“]+|[\s,;.!?"»”]+$/g,'').trim();
export const foldText=s=>String(s??'').normalize('NFC').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
export function fieldValues(text,k){
 const spec=resources[k];let raw=String(text).normalize('NFC'),fold=foldText(raw);
 // "fecha especial" and "fecha de entrega" are not field labels when
 // they are the noun of the creation command.
 if(['create','send'].includes(intentFor(raw))&&['specialDate','sharedDate'].includes(k)){
   const noun=/\bfecha(?:s)? especial(?:es)?\b/.exec(fold);
   if(noun){raw=raw.slice(noun.index+noun[0].length);fold=foldText(raw);}
 }
 const entries=Object.keys(spec.fields).map(f=>[f,labelPatterns[f]]).filter(x=>x[1]).sort((a,b)=>b[1].length-a[1].length);
 const rx=new RegExp('(?:^|[\\s,;])(?:'+entries.map(([f,p])=>'(?<'+f+'>'+p+')').join('|')+')(?=[\\s,:;=]|$)[\\s,:;=]*','g');
 const masked=fold.replace(/"[^"]*"|«[^»]*»|“[^”]*”/g,m=>'\u0001'.repeat(m.length));
 const hits=[...masked.matchAll(rx)];
 const args={},unresolved=[];
 for(let i=0;i<hits.length;i++){
    const hit=hits[i],key=entries.find(([f])=>hit.groups[f])?.[0];
    if(!key||Object.hasOwn(args,key))return null;
    let val=cleanValue(raw.slice(hit.index+hit[0].length,hits[i+1]?.index??raw.length));
    if(!val){unresolved.push(key);continue;}
    if(Array.isArray(spec.fields[key])){
      const value=norm(val);let converted=valueAliases[value]||value;
      if(k==='academic'&&key==='type'&&value==='trabajo')converted='assignment';
      if(!spec.fields[key].includes(converted)){unresolved.push(key);continue;}
      val=converted;
    }
    args[key]=val;
 }
 return {args,unresolved,hits:hits.length};
}
export function explicitFieldPlan(text,tools){
 if(tools.length===1&&tools[0].endsWith('.list'))return {tool:tools[0],args:{}};
 if(tools.length!==1||!tools[0].endsWith('.create')&&!tools[0].endsWith('.send'))return null;
 const [k]=tools[0].split('.'),spec=resources[k];
 const parsed=fieldValues(text,k);
 if(!parsed)return null;
 const {args,unresolved,hits}=parsed;
 // Explicitly missing/invalid fields can be completed on the card, but never
 // silently use a default for a field the user specified.
 if(unresolved.length)return null;
 if(hits<2){
   const head=norm(text).replace(lead,'');
   const bare=/^(?:cre\w*|registr\w*|agreg\w*|guard\w*|anot\w*|envi\w*|manda\w*)\s+(?:me\s+)?(?:(?:una?|la|el|mi|nuevo|nueva)\s+){0,3}(?:nota|actividad academica|actividad|evento|recuerdo|momento|deseo|fecha especial|carta|curso|ciclo(?: academico)?|horario(?: de clase(?:s)?)?)(?: en (?:mi espacio|nuestro espacio|el espacio compartido))?$/.test(head);
   if(!bare)return null;
 }
 if(/\b(?:recordatorio|ubicacion|prioridad|repeticion|foto|fotografia|imagen)\b/.test(norm(text))&&!['description','content'].some(f=>args[f]&&/\b(?:recordatorio|ubicacion|prioridad|repeticion|foto|fotografia|imagen)\b/.test(norm(args[f]))))return null;
 return {tool:tools[0],args};
}
export function renameParts(text){
 const raw=String(text).normalize('NFC'),f=foldText(raw);
 const m=/\b(?:(?:y\s+)?(?:que\s+)?(?:ahora\s+)?se\s+(?:llame|llamen|yame|yamen)|(?:se\s+)?pas(?:e|a|es|en)\s+a\s+llamar(?:se)?|nuevo\s+(?:titulo|nombre)(?:\s+sea)?)\b[\s,:;=]*/.exec(f);
 if(!m)return null;
 const rest=raw.slice(m.index+m[0].length);
 const boundary=/\s+(?:y\s+(?:que\s+)?(?:me\s+|la\s+|lo\s+)?(?:muev\w*|nueva\s+de|pas\w*|cambi\w*|modific\w*|pon\w*|actualiz\w*)|(?:y\s+)?(?:descripcion|contenido|categoria|fecha|hora)\s+|(?:por favor|porfa|gracias)(?:\s|$))/i.exec(foldText(rest));
 return {before:raw.slice(0,m.index),title:cleanValue(rest.slice(0,boundary?.index??rest.length)),rest:boundary?rest.slice(boundary.index).trim():''};
}

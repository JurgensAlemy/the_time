// Separación conservadora de conversación y acciones. No ejecuta operaciones.
// Las decisiones sobre identificadores y datos se verifican en los servicios.
import {capabilityQuestion} from './jkStructuredService';
import { normalized, parseJKTime, parseJKDate, validTime } from './jkActionParser';
const norm=v=>normalized(String(v??'').normalize('NFC'));
const q=v=>norm(v).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const edit=/\b(?:cambi\w*|edit\w*|modific\w*|actualiz\w*|renombr\w*|se llam[ea]\b|(?:se )?pas(?:e|a|ara|es|en) a llamar(?:se)?|muev\w*|pas(?:a|ame|alo|ala|es|arlo|arla)\b|traslad\w*|reprogram\w*|pospon\w*)\b/;
const record=/\b(?:actividad(?:es)?|evento(?:s)?|cita(?:s)?|recordatorio(?:s)?|nota(?:s)?|lista(?:s)?|reunion(?:es)?|tarea(?:s)?)\b/;
const concreteApp=/\b(?:the time|mi agenda|mis actividades|mis notas|mis apuntes|mi calendario|mis estudios|mi ciclo|mis cursos|mi horario de clases|mis tareas|mi perfil|mi cuenta|mi color favorito|tu (?:propio )?color|tu nombre|te llam\w*|del asistente|de la ia|apartado especial|nuestro espacio|mis cartas|mis deseos|mis recuerdos|mis fechas especiales|copia de seguridad|copia cifrada|backup|respaldo|mi almacenamiento|notificaciones|resumen diario|configuracion de la app|ajustes de la app)\b/;
const explicitVerb=/^(?:(?:oye|mira|ya|hola|bueno|no|ok|a ver|por favor|una consulta|una pregunta|quiero que|quisiera que|necesito que|quiero|quisiera|me gustaria|me puedes|me podrias|puedes|podrias) )*(?:agend\w*|programame|recuerdame|avisame|anota\w*|crea\w*|agrega\w*|registra\w*|guarda\w*|borr\w*|elimin\w*|edit\w*|modific\w*|actualiz\w*|cambi\w*|complet\w*|reabr\w*|marca\w*|muev\w*|pas\w*|reprogram\w*|pospon\w*)\b/;
const readRecord=/\b(?:que|cuales|cuant[ao]s|muestr\w*|revis\w*|dime|ver|lee\w*|tengo|pendientes|guardadas)\b/;
const setting=/\b(?:agenda|notas|calendario|inicio|ajustes|configuracion|universidad|mis estudios|apariencia|interfaz|estadisticas|almacenamiento|cuenta|notificaciones|resumen diario|voz|asistente|app|aplicacion|tema|color|apartado especial|nuestro espacio|cartas|deseos|recuerdos|fechas especiales)\b/;
const navVerb=/\b(?:abre\w*|navega\w*|lleva\w*|entra\w*|ve|vamos|ir|activa\w*|desactiva\w*|habilita\w*|inhabilita\w*|enciende\w*|apaga\w*)\b/;
const hypothetical=/\b(?:crees que (?:deberia|conviene|seria mejor)|me (?:aconsejas|recomiendas) (?:cambiar|editar|mover|renombrar)|que pasaria si|imagina que|supongamos que|como (?:puedo|se puede|se hace))\b/;
const externalTopic=/\b(?:viaje|viajes|viajar|turismo|destino|visitar|cusco|arequipa|fotografia|fotos|pelicula|peliculas|cine|videojuego|videojuegos|futbol|musica|cocinar|receta|programacion|lenguaje|novela|libro|animales|historia|ciencia|naturaleza|deportes|museo)\b/;
const actionScope=m=>m?.scope==='action';
function recentRecordScope(messages,agendaView){
 if(agendaView)return 'event';
 // Only the immediately preceding user action can open a reference to app data.
 for(let i=messages.length-1;i>=0;i--){const m=messages[i];if(m.role!=='user')continue;if(!actionScope(m))return '';
  const v=q(m.content);
  return /\b(?:agenda|actividades|eventos|actividad|evento|citas|reunion)\b/.test(v)?'event':/\b(?:notas|nota|lista|listas|apuntes)\b/.test(v)?'note':'';
 }
 return '';
}
export function runtimeScope(input,{messages=[],agendaView=null,pending=null,assistantName=''}={}){
 const v=q(input), app=concreteApp.test(v);
 const active=recentRecordScope(messages,agendaView);
 // Calendar context can resolve a record edit, but must not absorb a new topic.
 if(pending)return {allowApp:true,recordScope:active,reason:'pending'};
 if(capabilityQuestion(input,assistantName))return {allowApp:false,recordScope:'',reason:'capabilities'};
 if(hypothetical.test(v)&&!concreteApp.test(v))return {allowApp:false,recordScope:'',reason:'advice'};
 if(app)return {allowApp:true,recordScope:active,reason:'explicit'};
 if(/\b(?:(?:que|cuales|cuantos|cuantas) (?:cursos|clases|tareas|actividades|notas|eventos|recordatorios|profesores|cartas|deseos|recuerdos|fechas especiales) (?:tengo|hay|estan)|que tengo (?:hoy|manana|pendiente|programado|agendado)|que ciclo (?:estoy|llevo|tengo)|en que ciclo|como me llamo|quien eres|como te llamas|como es tu nombre|cual es tu nombre|que color tienes configurado|actividades pendientes|notas guardadas|cuanto tiempo llevamos juntos|mi pareja|mi persona especial)\b/.test(v))return {allowApp:true,recordScope:active,reason:'local-query'};
 if(/^(?:(?:oye|mira|hola|una consulta|una pregunta) )*(?:que es|que significa|por que|como funciona)\b/.test(v))return {allowApp:false,recordScope:'',reason:'concept'};
 if(record.test(v)&&(explicitVerb.test(v)||(edit.test(v)||readRecord.test(v))&&!externalTopic.test(v)&&!(/\b(?:recomend\w*|recomiend\w*|aconsej\w*)\b/.test(v)&&!edit.test(v)&&! /\b(?:tengo|guardadas|pendientes|agendad\w*)\b/.test(v))))return {allowApp:true,recordScope:active,reason:'record'};
 if(/\b(?:mi profesor|mis profesores|profesor de mi curso|horario de clases|ciclo academico|ciclo activo|tarea academica|actividad academica|proyecto academico|fecha especial|recuerdo especial|carta bloqueada|aniversario|apartado compartido|espacio compartido)\b/.test(v)&&(readRecord.test(v)||explicitVerb.test(v)||navVerb.test(v)))return {allowApp:true,recordScope:active,reason:'module'};
 if(active&&edit.test(v)&&!externalTopic.test(v))return {allowApp:true,recordScope:active,reason:'reference'};
 // Preserve strong imperative actions, including creation and settings.
 if(/^(?:(?:oye|mira|ya|hola|quiero que|quisiera que|me puedes|me podrias|por favor) )*(?:agend\w*|recuerdame|avisame|anotame|programame)\b/.test(v))return {allowApp:true,recordScope:active,reason:'imperative'};
 if(setting.test(v)&&navVerb.test(v)&&!externalTopic.test(v))return {allowApp:true,recordScope:active,reason:'navigation'};
 if(explicitVerb.test(v)&&setting.test(v)&&!externalTopic.test(v))return {allowApp:true,recordScope:active,reason:'setting'};
 // A general question does not become an action because a classifier predicts
 // a command. Explicit support for the user's requested operation is necessary.
 return {allowApp:false,recordScope:'',reason:'conversation'};
}
export function hasExplicitAppReference(input){return runtimeScope(input).allowApp;}
const trim=s=>String(s||'').trim().replace(/^[«“"':,\s]+|[»”"'.!?;,\s]+$/g,'').trim();
const cleanTail=s=>trim(s).replace(/\s+(?:por favor|porfa|porfis|gracias|si puedes|mejor)\s*$/i,'').trim();
const negative=/\b(?:no (?:quiero|quisiera|necesito|hace falta|se te ocurra|debes|deberias|pienses en|cambi\w*|edit\w*|modifi\w*|muev\w*|pas\w*|renombr\w*|reprogram\w*)|nunca|jamas|sin (?:cambiar|modificar|editar)|si (?:cambio|edito|modifico|me cambias))\b/;
const move=/\b(?:muev\w*|pas(?:a|ame|alo|ala|es|arlo|arla)\b(?! a llamar)|traslad\w*|reprogram\w*|pospon\w*|cambi\w*\s+(?:(?:su|la|el|mi)\s+)?(?:hora|horario|fecha|dia))\b/;
const renameCue=/\b(?:se llam[ea]|se llamara|(?:se )?pas(?:e|a|ara|es|en) a llamar(?:se)?|renombr\w*|(?:nuevo )?(?:nombre|titulo) (?:sea|es|a|por|como))\b/;
const rename=/\b(?:se llame|se llamara|(?:se )?pas(?:e|a|ara|es|en) a llamar(?:se)?(?: a)?|(?:nuevo )?nombre (?:sea|es)|(?:nuevo )?titulo (?:sea|es)|renombr\w*\s+(?:a|como)|(?:cambi\w*|pon\w*|modific\w*)\s+(?:su|el|la)\s+(?:nombre|titulo)\s+(?:a|por|como)|(?:nombre|titulo)\s+(?:a|por|como))\s+/;
const separator=/\s+(?:y|ademas|tambien|luego|despues|pero)\s+(?:(?:quiero|quisiera|necesito|me gustaria)\s+(?:que\s+)?|que\s+)?(?:(?:me|lo|la|le)\s+){0,3}(?=(?:muev\w*|pas\w*|traslad\w*|reprogram\w*|pospon\w*|cambi\w*|modific\w*|edit\w*|pon\w*|se llame|actualiz\w*|agrega\w*|borra\w*|quita\w*|con\b|sin\b))/;
function partsOfTitle(raw){
 const r=rename.exec(norm(raw));if(!r)return null;
 const start=r.index+r[0].length, tail=raw.slice(start), stop=separator.exec(norm(tail));
 return {value:cleanTail(stop?tail.slice(0,stop.index):tail),start,end:start+(stop?stop.index:tail.length)};
}
function escapeRx(s){return s.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&');}
function titleMentions(raw,rows,limit){
 const text=norm(raw.slice(0,limit));const out=[];
 for(const row of rows){
  const title=norm(row.title).trim();if(title.length<2)continue;
  const re=new RegExp('(^|[^\\p{L}\\p{N}])('+escapeRx(title)+')(?=$|[^\\p{L}\\p{N}])','u');
  const m=re.exec(text);if(m)out.push({row,start:m.index+m[1].length,end:m.index+m[0].length,title});
 }
 // An exact longer title can contain a shorter one. Do not select an unrelated
 // second mention or select between two records with the same title.
 return out.filter(a=>!out.some(b=>b.title.length>a.title.length&&b.start<=a.start&&b.end>=a.end));
}
function readRequestedTime(raw){
 const text=norm(raw);
 const ranges=[...text.matchAll(/\b(?:de|desde)\s+la(?:s)?\s+([^,;!?]{1,55}?)\s+a\s+la(?:s)?\s+([^,;!?]{1,65})/g)];
 if(ranges.length){
  const r=ranges.at(-1),target=raw.slice(r.index+r[0].lastIndexOf(r[2]),r.index+r[0].length);
  const startText='a las '+r[1].trim();const old=parseJKTime(startText);
  const oldHour=/^(\d{1,2}|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/.exec(r[1].trim())?.[1];
  const names=['','una','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce'];
  return {newTime:parseJKTime('a las '+target),oldTime:old.value,oldHour:oldHour?(oldHour==='uno'?1: /^\d+$/.test(oldHour)?Number(oldHour):names.indexOf(oldHour)):null};
 }
 const m=move.exec(text);if(!m)return null;
 const suffix=raw.slice(m.index+m[0].length);
 const t=parseJKTime(suffix);
 return t.start>=0?{newTime:t,oldTime:'',oldHour:null}:null;
}
const hasTimeMention=v=>/\b(?:a (?:la|las)|para (?:la|las)|de las|desde las|hora|horario|\d{1,2}:\d{2}|mediodia|medianoche)\b/.test(norm(v));
function hhmm(minutes){return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');}
const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
// Returns a safe proposal only for a well-defined edit. Existing handlers
// continue to handle other operations. Every mutation still requires a card.
export function resolveContextualEdit(input,{target,rows=[],now=new Date(),scope='',pending=null,viewRows=[]}={}){
 let raw=String(input||'').trim().normalize('NFC');
 // Zipformer a veces oye "la nueva" en "la muevas". Solo se normaliza
 // en una edición de Agenda con renombre y rango horario explícito.
 if(target==='event'&&renameCue.test(norm(raw))&&/\b(?:actividad|evento|cita|reunion)\b/.test(norm(raw))&&/\by que (?:me )?la nueva (?:de|desde) las? .+ a las? /i.test(raw))raw=raw.replace(/\by que (me )?la nueva (?=(?:de|desde) las? )/i,'y que $1la muevas ');
 const text=norm(raw);
 if(pending||!edit.test(text)||negative.test(text)||hypothetical.test(text)||/\b(?:como (?:puedo|se puede|se hace)|que pasaria|por ejemplo si|imagina|supongamos)\b/.test(text))return null;
 const explicitNote=/\b(?:nota|lista|apunte)\b/.test(text),explicitEvent=/\b(?:actividad|evento|cita|recordatorio|tarea)\b/.test(text);
 if(explicitNote&&explicitEvent)return null;
 if(target==='event'&&explicitNote||target==='note'&&explicitEvent)return null;
 if(!(scope===target||(target==='note'&&explicitNote)||(target==='event'&&(explicitEvent||/\breunion\b/.test(text)))))return null;
 let title=partsOfTitle(raw),time=target==='event'?readRequestedTime(raw):null;
 let timing=target==='event'&&move.test(text);
 // For simple "cambia X a Y", the same actual title resolution applies.
 // Limit lookup to the old-title portion, never a requested new title.
 let mentions=titleMentions(raw,rows,title?title.start:raw.length);
 if(mentions.length===1){
  const src=mentions[0],tail=raw.slice(src.end);
  const m=/^\s*(?:»|"|”)?\s*(?:a|por)\s+/.exec(norm(tail));
  if(m&&target==='event'&&/^(?:las?\b|\d{1,2}:\d{2}|mediodia\b|medianoche\b|hoy\b|manana\b|pasado manana\b|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b)/.test(norm(tail.slice(m[0].length)))){
   const destination='a '+tail.slice(m[0].length,title?Math.max(m[0].length,title.start-src.end):undefined);
   const t=parseJKTime(destination),d=parseJKDate(destination,now);
   if(t.start>=0)time={newTime:t,oldTime:'',oldHour:null};
   if(d.value||d.issue)timing={destination};
  }
  if(!title&&m&&!/^(?:las?\b|\d{1,2}:\d{2}|mediodia\b|medianoche\b|hoy\b|manana\b|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b)/.test(norm(tail.slice(m[0].length)))){
   const val=tail.slice(m[0].length),stop=separator.exec(norm(val));
   title={value:cleanTail(stop?val.slice(0,stop.index):val),start:src.end+m[0].length};
  }
 }
 if(title)mentions=titleMentions(raw,rows,title.start);
 // A numbered reference is permitted only within an actual previous
 // agenda listing. It cannot refer to a random matching record.
 if(!mentions.length&&target==='event'&&scope==='event'&&viewRows.length){
  const ord=/\b(?:la|el) (primer[ao]|segund[ao]|tercer[ao]|cuart[ao]|quint[ao]|sext[ao]|septim[ao]|octav[ao])\b/.exec(text);
  const numbers=['primer','segund','tercer','cuart','quint','sext','septim','octav'];
  let chosen=null;
  if(ord){const i=numbers.indexOf(ord[1].slice(0,-1));chosen=viewRows[i];}
  if(!chosen&&/\b(?:esa actividad|ese evento|esa cita|la actividad que (?:acabas de|me) (?:mostrar|mostraste)|esa misma)\b/.test(text)&&viewRows.length===1)chosen=viewRows[0];
  if(chosen)mentions=[{row:chosen,title:norm(chosen.title)}];
 }
 const named=mentions.length>0;
 if(!named)return renameCue.test(text)?{error:'No pude identificar con seguridad el registro que quieres renombrar. Dime su título exacto.'}:null;
 // If different old titles are referenced do not guess the selected one.
 const distinct=new Set(mentions.map(m=>m.title));
 if(distinct.size!==1)return {error:'Mencionaste varios registros. ¿Cuál quieres modificar primero?'};
 let selected=mentions.map(x=>x.row);
 if(time&&selected.length>1){
  if(time.oldTime)selected=selected.filter(e=>e.time===time.oldTime);
  else if(time.oldHour!=null)selected=selected.filter(e=>validTime(e.time)&&(+e.time.slice(0,2)%12||12)===(time.oldHour%12||12));
 }
 if(selected.length!==1)return {error:'Hay más de un registro posible. Dime el título y su fecha u hora exacta, o elige el registro en la pantalla.'};
 const row=selected[0];
 // Reject an explicitly wrong old time; do not silently shift the wrong event.
 if(time?.oldTime&&row.time!==time.oldTime)return {error:'La hora original que mencionaste no coincide con la guardada. Confirma cuál quieres mover.'};
 if(time?.oldHour!=null&&!time.oldTime&&(!validTime(row.time)||(+row.time.slice(0,2)%12||12)!==(time.oldHour%12||12)))return {error:'La hora original que mencionaste no coincide con la guardada. Confirma cuál quieres mover.'};
 const changes={};
 if(title){
  if(!title.value||title.value.length>100||/\b(?:y que|y quiero|y ademas|tambien quiero|elimina|borra)\b/.test(norm(title.value)))return {error:'No tengo claro el nuevo título. ¿Cómo quieres que se llame?'};
  changes.title=title.value;
 }
 if(time){
  if(!time.newTime.value)return {error:time.newTime.issue||'¿A qué hora exacta quieres mover esa actividad?'};
  changes.time=time.newTime.value;changes.allDay=false;
  if(validTime(row.endTime)&&validTime(row.time)&&mins(row.endTime)>mins(row.time)){
   const end=mins(changes.time)+mins(row.endTime)-mins(row.time);
   if(end>=1440)return {error:'Al conservar la duración, terminaría al día siguiente. Dime también la nueva hora de fin.'};
   changes.endTime=hhmm(end);
  }else changes.endTime='';
 }
 if(timing){
  const m=move.exec(text);
  const rest=timing.destination||raw.slice(m.index+m[0].length);
  // Resolve date only in the destination clause, not in the old-title query.
  const d=parseJKDate(rest,now);
  if(d.issue)return {error:d.issue};
  if(d.value)changes.date=d.value;
  if(!time&&hasTimeMention(rest))return {error:'No distinguí la nueva hora. Dímela incluyendo mañana o tarde.'};
 }
 if((renameCue.test(text)||/\b(?:nombre|titulo)\b/.test(text))&&!title)return {error:'No tengo claro el nuevo título. ¿Cómo quieres que se llame?'};
 if(!Object.keys(changes).length)return null;
 // Other explicit edit fields must not be silently discarded.
 if(/\b(?:descripcion|contenido|categoria|ubicacion|prioridad|repeticion|hora de fin|hora final|duracion|aviso)\b|\b(?:y|ademas|tambien)\s+(?:que\s+)?(?:me\s+)?(?:agreg\w*|quit\w*|elimin\w*|borr\w*|complet\w*|activ\w*|desactiv\w*)\b/.test(text))return {error:'Entendí una parte de la edición, pero hay otros campos que faltan resolver. No prepararé un cambio incompleto; dime esos campos por separado.'};
 return {row,changes};
}

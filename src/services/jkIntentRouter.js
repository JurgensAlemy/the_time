import {classifyJKIntent,normalizeIntent} from './jkIntentRuntime';
import {commandText,normalized} from './jkActionParser';

// El clasificador propone una intención. Los adaptadores conservan las palabras
// del usuario y sirven únicamente a operaciones previamente implementadas.
const negated=/\bno\s+(?:(?:quiero|necesito|deseo)\s+que\s+)?(?:(?:me|le|lo|la|los|las)\s+)?(?:edites|modifiques|cambies|borres|elimines|canceles|crees|guardes|generes|restaures|importes|envies|mandes|actives|desactives|habilites|inhabilites|pongas|reprogrames|muevas|renombres|completes|reabras|toques|hagas|te cambies|te llames|te pongas|renombres)\b/;
const help=/^(?:como (?:puedo|se puede|funciona|se usa)|explicame como|que es|que significa|para que sirve|ensename a usar|dame instrucciones|recuerda que|acuerdate de que)\b/;
const edit=/\b(?:edit\w*|modific\w*|cambi\w*|renombr\w*|actualiz\w*|reprogram\w*|muev\w*|mov\w*|traslad\w*|pospon\w*|pas(?:a|ala|alo|es|arla|arlo)|corrig\w*|ajust\w*|sustitu\w*|pon(?:le|gas|er)|llam\w*)\b/;
const remove=/\b(?:elimin\w*|borr\w*|cancel\w*|quit\w*|suprim\w*|retir\w*|descart\w*|anul\w*|saca\w*)\b/;
const done=/\b(?:complet\w*|finaliz\w*|termin\w*|hech[ao]|realizad[ao]|tacha\w*|lista|listo)\b/;
const reopen=/\b(?:reabr\w*|reactiv\w*|pendiente|desmarca\w*|por hacer)\b/;
const recordNouns={event:/\b(?:actividad|evento|cita|reunion|recordatorio|tarea|compromiso)\b/,note:/\b(?:nota|lista|apunte)\b/};
const create=/\b(?:cre\w*|guard\w*|agend\w*|program\w*|registr\w*|anot\w*|agreg\w*|anad\w*|apunt\w*|escrib\w*|haz\w*|pon\w*|reserv\w*|deja\w*)\b/;
const screenRules=[
 [/\b(?:nuestro espacio|espacio compartido|apartado compartido)\b/,'nuestro espacio'],
 [/\b(?:copias? de seguridad|respaldos?|backup)\b/,'copias de seguridad'],
 [/\b(?:informacion personal|perfil)\b/,'información personal'],
 [/\b(?:mis estudios|estudios|universidad)\b/,'mis estudios'],
 [/\b(?:agenda|calendario)\b/,'agenda'],[/\bnotas?\b/,'notas'],
 [/\b(?:recuerdos? locales|momentos locales)\b/,'recuerdos locales'],
 [/\bdeseos? locales\b/,'deseos locales'],[/\bfechas especiales\b/,'fechas especiales locales'],
 [/\bcartas(?: locales)?\b/,'cartas locales'],[/\b(?:apartado especial|espacio especial)\b/,'apartado especial'],
 [/\b(?:inicio|pantalla principal)\b/,'inicio'],[/\b(?:ajustes|configuracion)\b/,'ajustes'],
 [/\b(?:almacenamiento)\b/,'almacenamiento'],[/\b(?:notificaciones)\b/,'notificaciones'],
 [/\b(?:estadisticas)\b/,'estadísticas'],[/\b(?:apariencia|colores)\b/,'apariencia'],[/\b(?:cuenta)\b/,'mi cuenta'],
 [/\bresumen diario\b/,'resumen diario']
];
const modules=[
 [/\b(?:aviso|notificacion|recordatorio) (?:del|de) resumen diario\b/,'aviso del resumen diario'],
 [/\b(?:recordatorio de (?:respaldo|copia de seguridad)|avisos? de respaldo)\b/,'recordatorio de respaldo'],
 [/\bsonido (?:de|de las) notificaciones\b/,'sonido de notificaciones'],
 [/\bvibracion (?:de|de las) notificaciones\b/,'vibración de notificaciones'],
 [/\b(?:mis estudios|estudios|modulo (?:de )?estudios|espacio academico|universidad)\b/,'mis estudios'],
 [/\b(?:apartado especial|espacio especial|modulo (?:de )?persona especial)\b/,'apartado especial'],
 [/\bresumen diario\b/,'resumen diario']
];
const tailAfter=(text,re)=>{const m=re.exec(normalized(text));return m?text.slice(m.index+m[0].length).trim():'';};
const readPrefix=/(?:\b(?:que|cual(?:es)?|cuanto|cuanta|cuando|dime|consulta|muestra|muestrame|revisa|lee|busca|ver|ensename|sacame|repasa|apuntaste|anote|tengo|guardado)\b)/;
const mutations={
 event_edit:['event','edit',edit],event_delete:['event','delete',remove],event_complete:['event','complete',done],event_reopen:['event','reopen',reopen],
 note_edit:['note','edit',edit],note_delete:['note','delete',remove],
};
function dateSuffix(text){
    // El parser original decide fecha y semana con el texto original; nunca inventa día.
    const q=normalized(text);
    return /\b(?:hoy|manana|pasado manana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|semana|\d{1,2} de |\d{1,2}\/\d)/.test(q)?' '+text:'';
}

export function interpretJKIntent(input,name=''){
    const text=commandText(input,name),q=normalized(text);
    const classification=classifyJKIntent(input);
    const result={classification,original:text};
    if(negated.test(q))return {...result,negative:true};
    if(help.test(q)||/^(?:dime|explicame|ensename|muestrame)\s+como\s+(?:se|puedo|podria|funciona|usar|hacer)\b/.test(q))return {...result,help:true};
    // Para interruptores la polaridad explícita prevalece sobre la predicción.
    const matchingModules=modules.filter(([re])=>re.test(q));
    const module=matchingModules[0];
    const disableCue=/\b(?:desactiv\w*|deshabilit\w*|inhabilit\w*|apag\w*|quit\w*|ocult\w*|retir\w*|prescind\w*|deje de|deja de|dejar de|(?:ya )?no quiero (?:usar|utilizar|seguir)|(?:ya )?no necesito|no quiero seguir)\b/;
    const enableCue=/\b(?:activ\w*|habilit\w*|enciend\w*|prend\w*|volver a (?:usar|utilizar)|quiero (?:usar|utilizar)|necesito (?:usar|utilizar)|permite)\b/;
    if(module&&!/\b(?:actividad|tarea|curso|horario|ciclo|examen|recuerdo|carta|deseo)\b/.test(q)){
        const off=disableCue.test(q),on=enableCue.test(q);
        if((off||on)&&matchingModules.length>1&&/\by\b/.test(q))return {...result,clarification:'Mencionaste más de un ajuste. ¿Cuál quieres cambiar primero?'};
        if(off&&on&&!/\b(?:dejar de|deje de|(?:ya )?no quiero (?:usar|utilizar|seguir)|(?:ya )?no necesito|no quiero seguir)\b/.test(q))return {...result,uncertain:true,clarification:'¿Quieres activar o desactivar '+module[1]+'? No he cambiado nada.'};
        if(off||on)return {...result,command:(off?'desactiva ':'activa ')+module[1]};
    }
    if(!classification.accepted)return result;
    const id=classification.intent;
    if(id==='negative'&&/\b(?:no|nunca|jamas|sin)\b/.test(q))return {...result,uncertain:true,clarification:'No entendí con seguridad si quieres hacer un cambio o evitarlo. ¿Me lo aclaras? No hice cambios.'};
    if(id==='chat'||id==='help')return result;
    if(Object.hasOwn(mutations,id)){
        const [target,op,cue]=mutations[id],noun=recordNouns[target].exec(q);
        if(noun&&cue.test(q)){
            return {...result,record:{kind:'mutation',target,op,selector:text.slice(noun.index+noun[0].length).trim(),rawInput:text,semantic:true}};
        }
        return result;
    }
    if(id==='nav'){
        const found=screenRules.find(([re])=>re.test(q));
        const navCue=/\b(?:abre|abreme|abrir|lleva\w*|entra\w*|ir|vamos|naveg\w*|dirig\w*|dirij\w*|ponme|pantalla|menu|seccion)\b/.test(q);
        if(found&&navCue)return {...result,command:'abre '+found[1]};
    }
    if(id==='backup_create'&&/\b(?:respaldo|backup|copia(?: de seguridad| cifrada| de respaldo))\b/.test(q)&&/\b(?:gener\w*|cre\w*|haz\w*|export\w*|guarda\w*|prepar\w*|realiz\w*|saca\w*)\b/.test(q))return {...result,command:'haz una copia de seguridad'};
    if(id==='backup_verify'&&/\b(?:respaldo|backup|copia)\b/.test(q)&&/\b(?:verific\w*|valid\w*|revis\w*|comprob\w*|comprueb\w*|cheque\w*)\b/.test(q))return {...result,command:'verifica una copia de seguridad'};
    if(id==='backup_restore'&&/\b(?:respaldo|backup|copia)\b/.test(q)&&/\b(?:restaur\w*|import\w*|recuper\w*|carg\w*)\b/.test(q))return {...result,command:'restaura una copia de seguridad'};
    if(id==='account'&&/\b(?:cuenta|sesion|autentica\w*)\b/.test(q))return {...result,command:'abre mi cuenta'};
    if(id==='sync'&&/\b(?:sincroniz\w*|vincul\w*)\b/.test(q))return {...result,command:'abre sincronización'};
    if(id==='shared'&&/\b(?:nuestro espacio|compartid[ao]s?|envi\w*|mand\w*)\b/.test(q))return {...result,command:'abre nuestro espacio'};
    if(id==='agenda_read'&&readPrefix.test(q))return {...result,command:'muéstrame '+(/\b(?:pendiente|pendientes|por hacer|me queda)\b/.test(q)?'mis actividades pendientes':'mis actividades')+(/\b(?:todas|todos|todo)\b/.test(q)?' todas':'')+dateSuffix(text)};
    if(id==='event_read'&&recordNouns.event.test(q)&&readPrefix.test(q)){
        const rest=tailAfter(text,recordNouns.event).replace(/\s+(?:me la muestras|me lo muestras|cuando es|que hora tiene|me la ensenas)\s*$/i,'').trim();
        if(rest)return {...result,command:'muéstrame la actividad '+rest};
    }
    if(id==='note_read'&&/\b(?:notas?|listas?|apuntes?|anotaciones?)\b/.test(q)&&readPrefix.test(q)){
        const rest=tailAfter(text,/\b(?:nota|lista)\b/).replace(/^(?:de|llamada|titulada)\s+/i,'').trim();
        return {...result,command:rest?'lee la nota '+rest:'muéstrame mis notas'};
    }
    if(id==='studies_cycle'&&/\b(?:ciclo|semestre|periodo|etapa academica)\b/.test(q))return {...result,command:'en qué ciclo estoy'};
    if(id==='studies_courses'&&/\b(?:cursos?|materias?|asignaturas?|ramos)\b/.test(q))return {...result,command:'muéstrame mis cursos'};
    if(id==='studies_schedule'&&/\b(?:clases?|horarios?|universidad)\b/.test(q))return {...result,command:'qué clases tengo'+(dateSuffix(text)||' esta semana')};
    if(id==='studies_tasks'&&/\b(?:examen(?:es)?|tareas?|evaluaciones?|entregas?|universidad|academicos?|academicas?)\b/.test(q))return {...result,command:(/\b(?:examen(?:es)?|evaluaciones?)\b/.test(q)?'qué exámenes tengo pendientes':'qué pendientes académicos tengo')+dateSuffix(text)};
    if(id==='studies_teacher'){
        const m=/\b(?:profesor|profesora|docente|maestro)(?:\s+(?:del curso|de|del|para))\s+(.+)$/.exec(q);
        const alt=/\b(?:dicta|ensena|llevo)\s+(.+)$/.exec(q);
        const course=m||alt;
        if(course)return {...result,command:'quién es mi profesor de '+text.slice(text.length-course[1].length)};
    }
    const localReads={special_moments:['recuerdos|momentos','muéstrame nuestros recuerdos'],special_wishes:['deseos','muéstrame mis deseos'],special_dates:['fechas especiales|celebraciones|cumpleanos','muéstrame mis fechas especiales'],special_letters:['cartas|sobres','cuántas cartas tengo guardadas'],special_anniversary:['aniversario|relacion|juntos','cuándo es nuestro aniversario']};
    if(Object.hasOwn(localReads,id)&&! /\b(?:nuestro espacio|compartid[ao]s?|enviad[ao]s?|recibid[ao]s?|envia|manda)\b/.test(q)){
        const [cue,command]=localReads[id];
        if(new RegExp('\\b(?:'+cue+')\\b').test(q))return {...result,command:command+((id==='special_wishes'&&/\bpendientes?\b/.test(q))?' pendientes':(id==='special_wishes'&&/\bcumplidos?\b/.test(q))?' cumplidos':'')};
    }
    if(id==='reminder_create'){
        const rest=tailAfter(text,/\b(?:hazme acordar de|acuerdame|recuerdame|avisame(?: de)?|(?:un )?(?:recordatorio|aviso)(?: para| de)?)\b/);
        if(rest&&/\b(?:recuerd|avis|acord|recordatorio|aviso)\w*/.test(q))return {...result,command:'recuérdame '+rest};
    }
    const createDefs={
        event_create:[/\b(?:actividad|evento|cita|reunion|tarea)(?: llamada| titulada)?\b/,'crea una actividad '],
        note_create:[/\b(?:nota|apunte)(?: titulada| llamada| que diga| con texto)?\b/,'crea una nota '],
        list_create:[/\b(?:lista|checklist)(?: de)?\b/,'crea una lista '],
        studies_create:[/\b(?:tarea academica|actividad academica|examen|proyecto academico|trabajo academico)\b/,'registra una actividad académica '],
        wish_create:[/\b(?:deseo)(?: titulado| llamado)?\b/,'crea un deseo '],
        moment_create:[/\b(?:recuerdo especial|momento)(?: titulado| llamado)?\b/,'crea un recuerdo especial titulado '],
        date_create:[/\b(?:fecha especial)(?: titulada| llamada)?\b/,'crea una fecha especial llamada ']
    };
    if(Object.hasOwn(createDefs,id)&&create.test(q)){
        const [pattern,prefix]=createDefs[id],noun=pattern.exec(q);
        if(noun){
            // Conservar literalmente el dato, no insertar valores sugeridos por el modelo.
            const rest=text.slice(noun.index+noun[0].length).trim();
            if(id==='note_create'||id==='event_create'){
                // Mantener marcadores de título/contenido si estaban.
                return {...result,command:prefix+text.slice(noun.index+(id==='note_create'?(/^(?:nota|apunte)/.exec(noun[0])?.[0].length||noun[0].length):(/^(?:actividad|evento|cita|reunion|tarea)/.exec(noun[0])?.[0].length||noun[0].length))).trim()};
            }
            return {...result,command:prefix+rest};
        }
    }
    return result;
}

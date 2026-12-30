// Contextualiza solo el nombre de la aplicación; nunca cambia el título de un registro.
import {commandText,normalized} from './jkActionParser';
export function normalizeAppAliases(input){
    const v=String(input??'');
    const q=normalized(v);
    if(!/\b(?:color|tema|apariencia|interfaz|configuracion|aplicacion|app|ajustes)\b/.test(q)||/\b(?:actividad|evento|nota|lista|recuerdo|carta|curso|deseo)\b/.test(q))return v;
    return v.replace(/\b(?:la time|that time|data time|data taim|datatime|datain|data in|de taim|de time|detaim|detain|the taim|thetime|la taim|de taime|de ta[inm]|the taime)\b/gi,'The Time');
}
const readCue=/\b(?:saber|sepas|dime|digas|decir|decirme|dices|cuentame|cuenta|muestr\w*|mostr\w*|ver|veo|consulta\w*|revis\w*|repas\w*|lee\w*|leeme|ensena\w*|que|cual(?:es)?|cuantas?|cuantos?|tengo|hay|llevo|guardadas?|anote|apunte|escribi)\b/;
const mutationCue=/\b(?:edit\w*|modific\w*|cambi\w*|renombr\w*|elimin\w*|borr\w*|cancel\w*|registr\w*|crea(?:me|r|s)?|guarda(?:me|r|s)?|agrega\w*|completa\w*|reabre\w*|reprogram\w*|muev\w*|envia\w*|manda\w*|haz(?:me)?(?!\s+el favor)|ponle|ponme)\b/;
const politely=/\s+(?:porfa|por favor|porfis|gracias|si puedes|o no|vale|mejor|pues|ya|por favor ya)\s*[?!.]*$/i;
export function explicitLocalQuery(raw,name=''){
    const text=commandText(raw,name).replace(politely,'').trim(),q=normalized(text),full=normalized(raw);
    if(!q||!readCue.test(full)||mutationCue.test(q)||/^(?:por que|como (?:se|puedo|funciona)|que es|explicame|recuerda que|acuerdate de que)\b/.test(q))return null;
    const countOnly=/\b(?:cuantas?|cuantos?|cantidad|numero de|total de)\b/.test(q);
    // Distingue anotaciones personales y calificaciones. No adivinar calificaciones.
    if(/\b(?:notas?|calificaciones)\b/.test(q)&&/\b(?:academicas?|calificaciones|promedio|nota del curso|nota de examen)\b/.test(q))return {kind:'message',text:'¿Te refieres a calificaciones académicas o a tus notas guardadas en la aplicación?'};
    if(/\b(?:mi ciclo|ciclo actual|ciclo activo|ciclo academico|en que ciclo|en cual ciclo|que ciclo (?:estoy|tengo|llevo|curso))\b/.test(q)&&!/\b(?:cursos?|clases?|examenes|horarios?|tareas?)\b/.test(q))return {kind:'cycle'};
    if(/\b(?:mis notas|mis apuntes|mis anotaciones|notas (?:que tengo|que guarde|que he guardado|tengo|guarde|guardadas|he guardado)|apuntes (?:que tengo|que guarde|tengo|guarde)|cuantas notas|que notas|que apuntes)\b/.test(q)&&! /\b(?:nota (?:llamada|titulada|de)|lista de|contenido de|que dice|que contiene)\b/.test(q)){
        const scoped=/\b(?:mis notas|mis apuntes|mis anotaciones|notas)\s+(?:de|sobre|acerca de)\s+(.+)$/.exec(q);
        return {kind:'notes',search:scoped?text.slice(scoped.index+scoped[0].length-scoped[1].length).trim():'',details:false,countOnly};
    }
    if(/\b(?:agenda|actividades|eventos|compromisos|pendientes)\b/.test(q)&&! /\b(?:academicas?|universidad|cursos?|clases?|examen(?:es)?|notas?|recuerdos?|cartas?|deseos?|nuestro espacio|compartid[oa]s?)\b/.test(q)){
        // Este método no interpreta títulos ni construye una fecha: el parser existente lo hace.
        const days=/\b(?:hoy|manana|pasado manana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|semana|\d{1,2} de |\d{1,2}\/\d)/.test(q);
        const onlyToday=/\b(?:hoy|de hoy|este dia)\b/.test(q)&&!/\b(?:manana|semana|mes|ano|ayer|lunes|martes|miercoles|jueves|viernes|sabado|domingo|proximos|hasta|desde)\b/.test(q);
        return {kind:'agendaRequest',countOnly,onlyToday,pendingOnly:/\b(?:pendiente|pendientes|por hacer)\b/.test(q),command:'muéstrame mis actividades'+(/\b(?:pendiente|pendientes|por hacer)\b/.test(q)?' pendientes':'')+(/\b(?:todas|todos|total|cantidad)\b/.test(q)?' todas':'')+(days?' '+text:'')};
    }
    return null;
}
// El reloj y la zona horaria son los del dispositivo, no los recuerdos del LLM.
export function answerJKClock(input,name='',now=new Date()){
    const q=normalized(commandText(input,name)).replace(/[.,!?]+$/g,'').trim();
    if(/\b(?:actividad|evento|cita|reunion|curso|nota|examen|historia|nacio|horario de|ciclo)\b/.test(q))return '';
    if(/^(?:en )?que siglo (?:estamos|estoy|vivimos|es|somos)(?: (?:actualmente|ahora|hoy))?$/.test(q)||/^(?:cual es el siglo actual|que siglo es)$/.test(q)){
        const c=Math.ceil(now.getFullYear()/100);
        const roman=(n)=>{let r='';for(const [k,v] of [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])while(n>=k){r+=v;n-=k;}return r;};
        return 'Estamos en el siglo '+roman(c)+', en el año '+now.getFullYear()+'.';
    }
    if(/^(?:(?:en )?que ano (?:estamos|estoy|es|vivimos)|(?:cual es|dime) (?:el )?ano actual|que ano)(?: (?:actualmente|ahora|hoy))?$/.test(q))return 'Estamos en '+now.getFullYear()+'.';
    if(/^(?:que (?:fecha|dia) (?:es|estamos|es hoy|tenemos)(?: hoy)?|(?:en )?que (?:fecha|dia) estamos(?: hoy)?|cual es la fecha(?: de hoy)?|fecha de hoy|dime la fecha)(?: (?:actualmente|ahora))?$/.test(q))return 'Hoy es '+new Intl.DateTimeFormat('es-PE',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(now)+'.';
    if(/^(?:(?:que|cual) hora (?:es|tenemos)|(?:dime|dame) la hora|la hora actual|que hora)(?: (?:ahora|actualmente|es))?$/.test(q))return 'Son las '+new Intl.DateTimeFormat('es-PE',{hour:'numeric',minute:'2-digit',hour12:true}).format(now)+'.';
    return '';
}
const smallTalkReplies={
    greet:['¡Hola! ¿Cómo va todo?','¡Hey! Qué gusto escucharte.','Hola, ¿cómo estás?','¡Buenas! ¿Qué tal tu día?'],
    thanks:['De nada.','Para eso estoy.','Un gusto ayudarte.','No hay de qué.'],
    mood:['¡Bien! Me alegra estar aquí contigo. ¿Y tú?','Todo bien por aquí. ¿Cómo va tu día?','Estoy listo para acompañarte. Cuéntame, ¿cómo estás?','Bien, gracias por preguntar. ¿Qué tal tú?'],
    future:['Espero que te vaya muy bien. No puedo saber qué pasará, pero puedes ir paso a paso. ¿Qué tienes planeado para hoy?','Ojalá tengas un buen día. ¿Hay algo que te preocupe o que estés esperando con ganas?','No puedo predecir tu día, pero sí podemos preparar lo que tengas por delante. ¿Cómo te sientes hoy?','Me gustaría que te vaya bien. Si tienes algo importante hoy, podemos organizarlo juntos.'], 
    badDay:['Uy, lo siento. No tienes que resolverlo todo ahora. ¿Quieres contarme qué pasó?','Qué mal. Date un momento para respirar; no tienes que exigirte tanto. ¿Qué fue lo que te complicó el día?','Hay días así. Si te apetece, podemos hablar de lo que te está preocupando.'],
    weather:['No puedo ver el pronóstico sin conexión. Prefiero decírtelo antes que inventar el clima.','No tengo datos del tiempo en directo. Si quieres, puedo contarte cómo suele ser el clima de ese lugar en general.'],
    day:['Muy bien, gracias por preguntar. ¿Cómo estuvo tu día?','Todo tranquilo por aquí. Cuéntame, ¿qué tal te fue hoy?','Me alegra conversar contigo. ¿Cómo te ha ido?','Bien, aquí estoy para acompañarte. ¿Y cómo te fue a ti?'],
};
const replyCursor={};
function variedReply(key){const a=smallTalkReplies[key];const i=(replyCursor[key]??0)%a.length;replyCursor[key]=i+1;return a[i];}
// Solo consultas acotadas sobre el presente/futuro; una pregunta conceptual
// ("por qué cambia el clima", "clima de China en invierno") sigue al modelo.
export function asksLiveWeather(input){
    const q=normalized(input).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    if(!/\b(?:clima|tiempo|temperatura|lluvia|llover|llovera|pronostico)\b/.test(q))return false;
    if(/\b(?:por que|como funciona|que significa|clima historico|cambio climatico|suele ser|normalmente|promedio|en general|tipos de clima)\b/.test(q))return false;
    return /\b(?:hoy|manana|ahora|actual(?:mente)?|pronostico|en este momento|va a llover|llovera|como (?:crees|creen|creeis|piensas|va a|estara|esta|estaria|est[eé])|que tiempo hace|que clima hace|cual es el clima|que temperatura hace)\b/.test(q);
}
export function quickJKConversation(input,name=''){
    const q=normalized(commandText(input,name)).replace(/[.,!?]+$/g,'').trim();
    const clock=answerJKClock(input,name);if(clock)return clock;
    const plain=q.replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/^(?:(?:oye|mira|una consulta|una pregunta|a ver|ya|ok|hola) )+/,'').trim();
    if(/\b(?:como (?:crees que me ira|me ira|piensas que me ira|crees que me va a ir)|que tal crees que me ira) (?:el dia de )?hoy\b/.test(plain)&&!/\b(?:examen|cita|actividad|curso|nota|trabajo|reunion)\b/.test(plain))return variedReply('future');
    if(asksLiveWeather(plain)&&! /\b(?:crea|agrega|edita|borra|guarda|anota|agenda|recordatorio|nota)\b/.test(plain))return variedReply('weather');
    // Apoyo cotidiano sin diagnosticar ni sustituir atención urgente.
    if(/^(?:(?:que (?:me )?(?:aconsejarias|recomiendas|recomendarias|aconsejas|puedo hacer) (?:si )?)?(?:estoy teniendo|estoy pasando|tengo|he tenido|tuve) (?:un )?(?:muy )?mal dia|hoy (?:he tenido|tuve|tengo) un mal dia)$/.test(plain))return variedReply('badDay');
    if(/^(?:como esta|como estas|que tal estas)$/.test(plain))return variedReply('mood');
    // No asegurar que se oyeron palabras que el reconocedor pudo haber perdido.
    if(/\b(?:hablo|hablar|hable|susurro|susurrando)\b/.test(q)&&/\b(?:entiend\w*|entend\w*|escuch\w*|intent\w*|oyes|oir|oye|comprend\w*)\b/.test(q)&&!/\b(?:agenda|notas?|actividad|edita|crea|cambia|borra)\b/.test(q)){
        return 'Sí, recibí tu mensaje. Habla a tu ritmo: puedes hacer pausas y terminar cuando quieras. Si alguna palabra no queda clara, te pediré que me la aclares.';
    }
    if(/^(?:hola|buenas|buenos dias|buenas tardes|buenas noches)[.!?\s]*$/.test(normalized(input)))return variedReply('greet');
    if(/^(?:gracias|muchas gracias|mil gracias|te agradezco)[.!?\s]*$/.test(normalized(input)))return variedReply('thanks');
    if(/^(?:(?:como estas|como te encuentras|que tal|como te va)(?: (?:hoy|amigo|asistente))?)$/.test(q))return variedReply('mood');
    if(/^(?:(?:como estas|que tal|como te va)(?:[ ,]+y)?[ ,]+)?(?:como te fue(?: hoy| el dia)?|que tal (?:te fue|tu dia|el dia)|como estuvo tu dia|como va tu dia)[.!?\s]*$/.test(q))return variedReply('day');
    return '';
}
export function likelyAppOrder(input,name=''){
    const q=normalized(commandText(normalizeAppAliases(input),name));
    if(/^(?:recuerda que|acuerdate de que|que es|que significa|como se calcula|explicame la diferencia)\b/.test(q))return false;
    if(/\b(?:te llames|te llamaras|te llame|te vas a llamar|cambia tu nombre|tu nombre de ahora|ponte de nombre|renombrate)\b/.test(q)&&mutationCue.test(q)||/\b(?:adelante|desde hoy|desde ahora)\b.*\bte llam\w*\b/.test(q))return true;
    if(/\b(?:tu color|color de la app|color de the time|color del asistente|ajustes de|configuracion de|mi agenda|mis notas|mis estudios|mis actividades|mis cursos|mis cartas|mis recuerdos|copia de seguridad|copia cifrada|mi respaldo|mi backup)\b/.test(q)&&(readCue.test(q)||mutationCue.test(q)||/\b(?:quiero|quisiera|necesito|gustaria)\b/.test(q)))return true;
    return false;
}

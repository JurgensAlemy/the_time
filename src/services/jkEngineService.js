import {capabilityQuestion,JK_CAPABILITY_GUIDE} from './jkStructuredService';
import {hasExplicitAppReference} from './jkRuntimeService';
import {buildTopicFrame,topicPrompt,groundedTopicReply} from './jkTopicService';
import {isJKAppRequest,normalized} from './jkActionParser';
import {likelyAppOrder,quickJKConversation} from './jkConversation';
import { Capacitor, registerPlugin } from '@capacitor/core';
import {
    cleanJKText,
    getJKState,
    getJKProfileContext,
    selectJKMemories,
    saveJKUserMessage,
    saveJKAssistantMessage,
    saveJKEnglishMessage,
} from './jkMemoryService';

const JKEngine = registerPlugin('JKEngine');
const personalityPrompt = {
    cercano: 'cercano', tranquilo: 'tranquilo', alegre: 'alegre', directo: 'directo',
};
let busy = false;
let cancelRequested = false;
let viewers = 0;
let releaseTimer;
let releasing = null;
const subscribers = new Set();

export function subscribeJKBusy(listener) {
    subscribers.add(listener);
    return () => subscribers.delete(listener);
}
export function isJKBusy() { return busy; }

function setBusy(value) {
    busy = value;
    subscribers.forEach(listener => listener());
}

function isAndroid() {
    return Capacitor.getPlatform() === 'android';
}

export async function getJKStatus() {
    if (!isAndroid()) {
        return { bridgeReady: false, engineReady: false, modelReady: false, platform: 'web' };
    }
    return JKEngine.getStatus();
}

// Conserva el modelo entre mensajes; libera RAM al salir del módulo.
// Si el usuario sale mientras JK responde, guarda primero la respuesta.
function scheduleRelease() {
    clearTimeout(releaseTimer);
    if (busy || viewers > 0 || !isAndroid()) return;
    releaseTimer = setTimeout(() => {
        if (busy || viewers > 0) return;
        const promise = releaseJK().catch(console.error);
        releasing = promise;
        promise.finally(() => { if (releasing === promise) releasing = null; });
    }, 500);
}
export function attachJKView() {
    viewers += 1;
    clearTimeout(releaseTimer);
    return () => {
        viewers = Math.max(0, viewers - 1);
        scheduleRelease();
    };
}

// Reglas de conversación, no entrenamiento del modelo ni respuestas memorizadas.
const javaPythonFacts='Ambos son lenguajes generales: Java, tipado estático; Python, dinámico y sintaxis concisa.';
const isJavaPython=q=>/\bjava\b/.test(q)&&/\bpython\b/.test(q);
const comparison=q=>/\b(?:diferencias?|compar\w*|vs|versus)\b/.test(q);
const recommendation=q=>/\b(?:recomend\w*|recomiend\w*|aconsej\w*|aprender\w*|elegir\w*|empez\w*|escog\w*|convien\w*)\b/.test(q);
const personalRecommendation=q=>/\b(?:me recomend\w*|me recomiend\w*|me aconsej\w*|me conviene|deberia aprender|cual aprendo)\b/.test(q);
const recall=q=>/\b(?:te acuerdas|recuerdas|te dije|te conte|te comente|hablamos de|lo que te dije)\b/.test(q);
const GOAL_QUESTION='Depende de lo que quieras hacer. ¿Qué te gustaría aprender o desarrollar?';
const goalWords=/\b(?:para (?:hacer|crear|desarrollar|programar|trabajar|estudiar|aprender|construir)|proyecto|aplicacion|app|celulares|movil|android|ios|web|automatiz\w*|datos|backend|juego|empresa|universidad|curso|trabajo|principiante|estudiante|desde cero|sin experiencia)\b/;
const goalAnswer=q=>goalWords.test(q)&&!/^(?:que|cual|como|por que|cuando|cuanto|donde)\b/.test(q.replace(/^[¿¡ ]+/,''))&&!/\b(?:cambiando de tema|otra pregunta|olvida eso)\b/.test(q);
const detailCue=/\b(?:paso a paso|en detalle|detalladamente|con mucho detalle|explicacion completa|a profundidad|con ejemplos|dame ejemplos|haz una lista|enumera|todas las diferencias|amplia|desarrolla la respuesta|continua la explicacion)\b/;
const shortCue=/\b(?:breve|corto|cortito|en pocas palabras|resumido|sencill[oa]|simple|sin tantos detalles)\b/;
const casualCue=/\b(?:como estas|como te va|mal dia|me siento|me desanim\w*|me preocup\w*|me ira|que tal|te gusta|te parece|que opinas|me aconsejas|me aconsejarias|me recomendarias|que me recomiendas)\b/;
export function responsePlan(input){
    const q=normalized(input);
    if(shortCue.test(q))return {mode:'brief',maxTokens:64};
    if(detailCue.test(q))return {mode:'detail',maxTokens:176};
    if(casualCue.test(q))return {mode:'chat',maxTokens:64};
    return {mode:'normal',maxTokens:92};
}
const privacy=/\b(?:contrasena|clave privada|token de acceso|solicitud de copia de seguridad|copia cifrada)\b/;
const safeUser=(m,name)=>m?.role==='user'&&m.scope!=='action'&&m.scope!=='english'&&!privacy.test(normalized(m.content))&&!hasExplicitAppReference(m.content);
const safeReply=m=>m?.role==='assistant'&&m.scope!=='action'&&m.scope!=='english'&&!privacy.test(normalized(m.content));
const stopWords=new Set('tengo tiene tienes tenia quiero queria queremos sabes saber decir dices dicho dije conte contar comente comentas recuerdas recordar acuerdas hace rato ahora antes luego despues mismo misma habia hablar hablamos hacer hacerlo cosa cosas algo alguna algunas alguno algunos sobre cual cuanto donde como quien cuando porque seria puede puedo puedes podemos nuestro nuestra este esta estos estas eso esos esa esas aqui alli ahi del las los una uno para por con que quien sin hay muy mas menos'.split(' '));
function keywords(input){
    return new Set((normalized(input).match(/[\p{L}\p{N}]{4,}/gu)||[]).filter(w=>!stopWords.has(w)).map(w=>w.replace(/(?:ciones|cion)$/,'cion').replace(/(?:ando|iendo|aron|ieron|aria|arias|ar|er|ir)$/,'').replace(/(?:es|s)$/,'')).filter(w=>w.length>=3));
}
function retrieveUserRecall(recent,query,name){
    const words=keywords(query);
    let best=null,bestScore=0;
    for(let i=recent.length-1;i>=Math.max(0,recent.length-60);i--){
        const item=recent[i];
        if(!safeUser(item,name)||recall(normalized(item.content))||/[?¿]/.test(item.content)||/^(?:que|como|cual|cuando|donde|por que|explicame)\b/.test(normalized(item.content).trim()))continue;
        const overlap=[...keywords(item.content)].filter(w=>words.has(w));
        const score=overlap.reduce((sum,w)=>sum+(w.length>=6?2:1),0);
        if(score>bestScore){bestScore=score;best=item;}
    }
    return bestScore>=2?cleanJKText(best.content,180):'';
}
function lastExchange(recent){
    let index=-1;
    for(let i=recent.length-1;i>=0;i--)if(recent[i].role==='user'){index=i;break;}
    return index<0?null:{index,user:recent[index],reply:recent.slice(index+1).reverse().find(m=>m.role==='assistant')};
}
const textKey=value=>normalized(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const topicShift=/\b(?:cambiando de tema|otra (?:pregunta|curiosidad|consulta)|tema distinto|olvida eso|por cierto)\b/;
const referential=/^(?:no (?:me refiero|podria|puedo|seria)|o sea|y |entonces\b|pero\b|continua\b|sigue\b|amplia\b|explicame mas\b|dime mas\b|que mas\b|cual de\b|cual me (?:recomend\w*|recomiend\w*|aconsej\w*)|por que\b|igual me (?:recomend\w*|recomiend\w*))|\b(?:de los dos|de las dos|lo anterior|lo que dijiste|eso que|esa respuesta|el otro|la otra|lo mismo|ese tema|en ese caso|al respecto|sobre ellas|sobre ellos|sobre eso|sobre ella|sobre el|de esa saga|de ese juego|toda la saga|esa pelicula|ese videojuego|cual despues|dijiste|me dijiste|la de [0-9]+|el de [0-9]+|uno de [0-9]+|una de [0-9]+|no podria|no puedo usar|y si uso|en vez de|en lugar de|cual otra|cual otro|a que te refieres|por ejemplo de)\b/;
const answering=/^(?:quiero|quisiera|me gustaria|para |por |porque |mas que nada|solo |simplemente|si\b|no\b|un[ao]? |bueno|pues|creo que|en realidad|la verdad|es para|seria |tengo |estoy |me siento|a veces|tambien|puede ser)\b/;
const asksGoal=text=>/\b(?:que te gustaria (?:hacer|aprender|desarrollar|crear)|para que (?:lo quieres|quieres|necesitas|te interesa)|que quieres (?:hacer|aprender|desarrollar|crear)|cual es tu objetivo|que te interesa (?:hacer|aprender|desarrollar)|que tipo de (?:proyecto|aplicacion)|que te gustaria aprender)\b/.test(textKey(text));
const asksQuestion=text=>/[?¿]/.test(String(text||''))||asksGoal(text);
function recentChoice(recent,name){
    // Busca una comparación entre los últimos cuatro turnos, aunque se canceló
    // una respuesta o el usuario tuvo que repetir la pregunta.
    let seen=0;
    for(let i=recent.length-1;i>=0;i--){
        const m=recent[i];
        if(m.role!=='user')continue;
        if(++seen>4||m.scope==='action'||!safeUser(m,name)||topicShift.test(textKey(m.content)))break;
        const q=textKey(m.content);
        if(comparison(q)||isJavaPython(q))return cleanJKText(m.content,145);
        // Una pregunta completa de otro asunto termina el tema pendiente.
        if(/^(?:que|como|cual|cuando|donde|quien)\b/.test(q)&&!recommendation(q)&&!referential.test(q))break;
    }
    return '';
}
export function conversationContext(messages,name=''){
    const current=messages.at(-1);
    const query=current?.content||'';
    const q=textKey(query),recent=messages.slice(0,-1);
    const last=lastExchange(recent);
    if(!last||!safeUser(current,name))return null;
    if(recall(q)){
        const recalled=retrieveUserRecall(recent,query,name);
        if(recalled)return {previous:recalled,reply:'',topicOnly:true,recalled:true};
        // No usar un tema no relacionado para completar un recuerdo ausente.
        return null;
    }
    if(topicShift.test(q)||!safeUser(last.user,name))return null;
    const choice=recentChoice(recent,name);
    const previous=textKey(last.user.content),lastReply=safeReply(last.reply)?cleanJKText(last.reply.content,115):'';
    const goalFollow=choice&&asksGoal(lastReply)&&(goalAnswer(q)||answering.test(q))&&!/^(?:que|cual|como|por que|cuando|cuanto|donde)\b/.test(q);
    if(goalFollow){
        return {previous:choice,reply:'',topicOnly:true,goalReply:true};
    }
    // Una recomendación elíptica puede seguir a la comparación incluso
    // si se repitió o canceló un turno y aunque el ASR oyera "igual".
    if(choice&&recommendation(q)&&(referential.test(q)||personalRecommendation(q))&&!goalWords.test(q)){
        return {previous:choice,reply:'',topicOnly:true,choice:true};
    }
    const answeringPrevious=asksQuestion(lastReply)&&answering.test(q)&&!/[?¿]/.test(query);
    const currentTopic=buildTopicFrame([current],{safeUser:m=>safeUser(m,name)});
    const previousTopic=buildTopicFrame([last.user],{safeUser:m=>safeUser(m,name)});
    if(currentTopic&&previousTopic&&currentTopic.domain!==previousTopic.domain&&!referential.test(q))return null;
    const overlap=[...keywords(query)].filter(w=>keywords(last.user.content+' '+lastReply).has(w)&&w.length>=4);
    const follow=referential.test(q)||answeringPrevious||overlap.length>=2;
    if(!follow)return null;
    // Contexto acotado: preserva la última pregunta/respuesta; para una
    // contestación breve, añade la comparación anterior si aún está activa.
    return {previous:cleanJKText(last.user.content,110),reply:lastReply,topicOnly:false,anchor:choice&&choice!==last.user.content?choice:''};
}
function recallAnswer(context){
    const value=context?.recalled?context.previous:'';
    if(!value)return '';
    // Usa una declaración recuperada del usuario, no inventa una escena.
    const verb=value.match(/^(?:mira[, ]+|bueno[, ]+|pues[, ]+)?(?:yo )?(quiero|quisiera|me gustaría|me gustaria|tengo pensado|estoy pensando en)\s+(.+)$/i);
    if(verb){
        const map={'quiero':'querías','quisiera':'querías','me gustaria':'te gustaría','tengo pensado':'tenías pensado','estoy pensando en':'estabas pensando en'};
        const tail=verb[2].trim().replace(/[.!?]+$/,'');
        // Mantén una cita si la frase tiene posesivos o cláusulas en primera
        // persona que no se puedan reformular de forma segura.
        if(tail&&!/\b(?:yo|me|mi|mis|nos|nuestro|mia|mio)\b/i.test(tail))return 'Sí, me dijiste que '+map[normalized(verb[1])]+' '+tail+'.';
    }
    return 'Sí, me comentaste esto: «'+value+'».';
}
export function contextualJKReply(messages,name=''){
    const query=messages.at(-1)?.content||'';
    const q=textKey(query),relevant=conversationContext(messages,name);
    if(relevant?.recalled&&recall(q))return recallAnswer(relevant);
    // Pregunta por el objetivo al elegir entre alternativas; no depende de
    // que la persona utilice la misma frase de una prueba.
    const learning=/\b(?:aprender|estudiar|empezar|comenzar|programar|lenguaje)\b/.test(q);
    const choosing=personalRecommendation(q)||/\b(?:cual de los dos|cual de las dos|cual deberia|por cual empiezo|igual me (?:recomend\w*|recomiend\w*))\b/.test(q);
    const compared=comparison(textKey(relevant?.previous||''))||isJavaPython(q);
    if(learning&&choosing&&compared&&!goalWords.test(q)&&!goalWords.test(textKey(relevant?.previous||''))&&!relevant?.goalReply)return GOAL_QUESTION;
    return '';
}
// El estilo viene de los diálogos de referencia, no de las afirmaciones personales.
export function buildJKPrompt(messages,state,profile,modelProfile='legacy',now=new Date()){
    const prefs=state.preferences;
    const query=cleanJKText(messages.at(-1)?.content||'',1500);
    const q=normalized(query),context=conversationContext(messages,prefs.name);
    const frame=buildTopicFrame(messages,{safeUser:m=>safeUser(m,prefs.name)});
    const plan=responsePlan(query);
    const date=new Intl.DateTimeFormat('es-PE',{day:'2-digit',month:'2-digit',year:'numeric'}).format(now);
    const person=cleanJKText(profile.name||'',40);
    const system=[
        'Eres '+cleanJKText(prefs.name,24)+', IA local. Tutea con tono '+(personalityPrompt[prefs.personality]||'cercano')+'.',
        plan.mode==='detail'?'Explica con ejemplos claros.':'Habla como un amigo: 1–3 frases sencillas y directas.',
        'Responde directamente, sin inventar hechos ni vivencias. Si pide una opción, da una. Sin saludos repetidos.',
    ];
    // El nombre y la fecha no aportan nada a una comparación o charla normal.
    // Las consultas explícitas del reloj ya usan el reloj real.
    if(/\b(?:hoy|manana|ayer|fecha|actualmente|este ano|esta semana)\b/.test(q))system.push('Fecha local: '+date+'. No la menciones si no se pide.');
    if((/\b(?:mi nombre|como me llamo|quien soy)\b/.test(q))&&person)system.push('Usuario: '+person+'.');
    if(/\b(?:me desanim\w*|me preocup\w*|me siento|me da miedo|estoy triste|me cuesta|estoy nervios\w*)\b/.test(q))system.push('Escucha y reconoce lo que siente; evita sermones.');
    if(recall(q)||/\b(?:mi favorito|mi favorita|mi nombre|como me llamo|recuerda|lo que sabes de mi)\b/.test(q)){
        const relevant=selectJKMemories(state.memories||[],query,160);
        if(relevant)system.push('Datos recordados: '+relevant);
        if(recall(q)&&!context&&!relevant)system.push('No consta el recuerdo; reconoce la duda.');
    }
    const topics=normalized(query+' '+(context?.previous||''));
    if(isJavaPython(topics)&&(comparison(q)||recommendation(q)||context?.goalReply))system.push(javaPythonFacts);
    else if(comparison(q))system.push('Compara ambos en la primera frase.');
    if(context?.goalReply)system.push('Ya dio su objetivo; aconseja ahora.');
    else if(recommendation(q)&&(!frame||frame.intent==='chat'))system.push('Da una opción concreta.');
    if(/\b(?:no podria|podria usar|podria elegir|en vez de|en lugar de|otras opciones|otra opcion|o seria|o podria)\b/.test(q))system.push('Evalúa la alternativa, no la descartes sin motivo.');
    if(frame){
        if(!context||frame.topic||frame.intent!=='chat')system.push(topicPrompt(frame));
        if(frame.anchor&&!context&&!frame.topic)system.push('Antes preguntó: '+cleanJKText(frame.anchor,120));
    }
    const turn=(role,content)=>'<|im_start|>'+role+'\n'+content+'<|im_end|>\n';
    const lines=[];
    if(frame?.topic&&frame.anchor&&frame.intent!=='chat'&&!context?.recalled&&!context?.goalReply){
        // El anclaje procede del usuario, no de una respuesta previa que pudo alucinar.
    } else if(context){
        if(context.topicOnly)system.push((context.recalled?'Antes dijo: ':context.goalReply?'Elección pendiente: ':'Tema: ')+context.previous);
        else{if(context.anchor)system.push('Tema: '+cleanJKText(context.anchor,100));system.push('Antes, usuario: '+context.previous+(context.reply?' / Respuesta: '+context.reply:''));}

    }
    lines.push(turn('user',query));
    const noThinking=modelProfile==='qwen35'?'<think>\n\n</think>\n\n':'';
    return turn('system',system.filter(Boolean).join('\n'))+lines.join('')+'<|im_start|>assistant\n'+noThinking;
}
// Frena una contradicción comprobable del anclaje y corrige el trato personal
// únicamente en una recomendación explícitamente dirigida a quien conversa.
export function reviewJKConversation(answer,messages,profile){
    const q=normalized(messages.at(-1)?.content||'');
    const context=conversationContext(messages);
    const topic=normalized(q+' '+(context?.previous||''));
    if(isJavaPython(topic)&&comparison(q)&&(/\bjava (?:es|seria) (?:un|el) sistema operativo\b|\bjava (?:es|seria) (?:un|el) lenguaje de proposito especifico\b/.test(normalized(answer))||!/\bjava\b/.test(normalized(answer))||!/\bpython\b/.test(normalized(answer)))){
        return 'Java y Python sirven para muchos tipos de proyectos. Python suele ser más sencillo para empezar; Java tiene reglas más estrictas sobre los tipos de datos. La elección depende de lo que quieras hacer.';
    }
    if(personalRecommendation(q)&&profile.name){
        const name=String(profile.name).replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
        answer=answer.replace(new RegExp('no conozco a '+name+' ni sus','gi'),'no conozco todavía tus')
            .replace(/\bno puedo recomendarle\b/gi,'no puedo recomendarte')
            .replace(/\bpuedo recomendarle\b/gi,'puedo recomendarte');
    }
    if(!/\b(?:fecha|que dia|quien eres|tu nombre|como te llamas|presentate)\b/.test(q)){
        answer=answer.replace(/^Hola[, ]+(?:[\p{L}]+[,!. ]+)?(?:soy|me llamo) [^.!?]+[.!?]\s*/iu,'').trim()||answer;
    }
    return answer;
}

export async function askJK(messages) {
    if (!isAndroid()) throw new Error('El motor local de JK está disponible en Android.');
    if (releasing) await releasing;
    const [state, profile] = await Promise.all([getJKState(), getJKProfileContext()]);
    const status = await getJKStatus();
    const modelProfile = status.modelProfile || "legacy";
    const prompt = buildJKPrompt(messages, state, profile, modelProfile);
    const query=String(messages.at(-1)?.content||'');
    const plan=responsePlan(query);
    if(cancelRequested)return null;
    const result = await JKEngine.generate({ prompt, maxTokens: plan.maxTokens, modelProfile });
    if(cancelRequested||result.cancelled)return null;
    // No mostrar razonamiento del modelo ni tokens de control.
    const cleaned=String(result.text||'').replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/<think>[\s\S]*$/gi,'').replace(/<\/?think>/gi,'').split('<|im_end|>')[0];
    console.info('[JKEnginePerf]', {modelProfile, elapsedMs:result.elapsedMs});
    let answer=cleanJKText(cleaned, 2000);
    if(!answer)return '';
    if(result.finishReason==='limit'){
        const complete=answer.match(/^[\s\S]*[.!?…](?=\s|$)/)?.[0];
        if(complete&&complete.length>20)answer=complete+(plan.mode==='detail'?' Si quieres, puedo continuar.':'');
        else answer=answer.replace(/[,:;\s]+$/,'')+'… Me faltó terminar la idea.';
    }
    return reviewJKConversation(answer,messages,profile);
}

export async function sendJKMessage(text,correctionNote='',{conversationOnly=false}={}) {
    if (busy) throw new Error('Espera a que termine la respuesta.');
    if (!isAndroid()) throw new Error('El motor local de JK está disponible en Android.');
    cancelRequested=false;
    setBusy(true);
    clearTimeout(releaseTimer);
    try {
        const { reply } = await saveJKUserMessage(text);
        if (cancelRequested) return null;
        if (reply) return reply;
        if(capabilityQuestion(text)){
            await saveJKAssistantMessage(JK_CAPABILITY_GUIDE);return JK_CAPABILITY_GUIDE;
        }
        if((!conversationOnly||hasExplicitAppReference(text))&&(isJKAppRequest(text)||likelyAppOrder(text))){const answer='No entendí exactamente qué necesitas dentro de The Time. ¿Me aclaras qué quieres consultar o cambiar?';await saveJKAssistantMessage(answer);return answer;}
        const state = await getJKState();
        const spanishMessages=state.messages.filter(m=>m.scope!=='english');
        const frame=buildTopicFrame(spanishMessages,{safeUser:m=>safeUser(m,state.preferences.name)});
        const natural=quickJKConversation(text,state.preferences.name)||contextualJKReply(spanishMessages,state.preferences.name)||groundedTopicReply(frame);
        let answer = natural||await askJK(spanishMessages);
        if(cancelRequested||answer===null)return null;
        // La herramienta nunca ejecutó una operación en esta ruta.
        if(/\b(?:ya me llamo|cambie (?:mi nombre|tu |el color)|actualice (?:tu |el |mi )|(?:he |ya )?(?:guardado|eliminado|modificado|creado|restaurado) (?:tu |la |el |una copia)|te he (?:guardado|cambiado|agendado))\b/.test(normalized(answer))) {
            answer='Puedo ayudarte con eso, pero todavía no hice ningún cambio. ¿Qué quieres que modifique exactamente?';
        }
        if (!answer) throw new Error('JK no generó texto.');
        if(correctionNote)answer=cleanJKText(correctionNote,120)+' '+answer;
        await saveJKAssistantMessage(answer);
        return answer;
    } finally {
        setBusy(false);
        scheduleRelease();
    }
}

export async function releaseJK() {
    if (isAndroid()) await JKEngine.release();
}

export async function cancelJKGeneration(){
    if(!busy)return;
    cancelRequested=true;
    if(isAndroid())await JKEngine.cancelGeneration();
}

// El planificador comparte los pesos del chat, pero nunca guarda texto generado
// como respuesta ni ejecuta acciones. La gramática restringe el formato.
export async function generateJKToolPlan(prompt,grammar){
    if(busy)throw new Error('Hay una respuesta en curso.');
    if(!isAndroid())throw new Error('El planificador local necesita Android.');
    cancelRequested=false;setBusy(true);clearTimeout(releaseTimer);
    try{
        if(releasing)await releasing;
        const status=await getJKStatus();
        if(!status.engineReady||!status.modelReady)throw new Error('El modelo local no está listo.');
        if(cancelRequested)return null;
        const result=await JKEngine.generate({prompt,grammar,maxTokens:220,modelProfile:status.modelProfile||'legacy'});
        if(cancelRequested||result.cancelled)return null;
        return JSON.parse(result.text);
    }finally{setBusy(false);scheduleRelease();}
}

// English beta shares the existing local engine lock and never enters action parsers.
export async function sendJKEnglishMessage(input) {
    if(busy)throw new Error('Please wait for the current reply.');
    if(!isAndroid())throw new Error('English conversation requires the Android local model.');
    const text=cleanJKText(input);
    if(!text)return '';
    cancelRequested=false;
    setBusy(true);clearTimeout(releaseTimer);
    try{
        if(releasing)await releasing;
        const state=await getJKState();
        // Never store potential credentials or private letter/backup requests in this test mode.
        const privateRequest=/\b(?:password|passcode|secret key|access token|private key|backup|restore|letter|contrase[nñ]a|respaldo|carta)\b/i.test(text);
        const appRequest=privateRequest||/\b(?:create|add|save|delete|remove|change|edit|update|schedule|cancel|open|show|list|complete|mark|set|send|write|remember|read|find|set up)\b/i.test(text)&&/\b(?:note|notes|event|events|activity|activities|calendar|agenda|reminder|reminders|task|tasks|profile|settings|memory|appointment|appointments|my schedule|my data|widget|the time|app|letter|wish|moment)\b/i.test(text);
        if(appRequest){
            const answer='English conversation is available in this preview. To manage your notes, agenda, memories or other app data, switch JK back to Spanish. I have not changed anything.';
            if(privateRequest)return {text:answer,private:true};
            await saveJKEnglishMessage('user',text);
            await saveJKEnglishMessage('assistant',answer);
            return {text:answer};
        }
        await saveJKEnglishMessage('user',text);
        const status=await getJKStatus();
        if(!status.engineReady||!status.modelReady)throw new Error('The local conversation model is not ready.');
        const modelProfile=status.modelProfile||'legacy';
        const tone={cercano:'warm',tranquilo:'calm',alegre:'cheerful',directo:'direct'}[state.preferences.personality]||'warm';
        const turn=(role,content)=>'<|im_start|>'+role+'\n'+content+'<|im_end|>\n';
        const system='You are '+cleanJKText(state.preferences.name,24)+', a local AI assistant. Reply in English in a '+tone+' and natural tone. Be concise, factual and helpful. Do not invent memories, experiences or facts. You cannot inspect or modify The Time records in English preview. Never claim to perform an app action. If asked to manage app data, tell the user to switch to Spanish.';
        const recent=state.messages.filter(m=>m.scope==='english').slice(-4).map(m=>turn(m.role,cleanJKText(m.content,250))).join('');
        const prompt=turn('system',system)+recent+turn('user',text)+'<|im_start|>assistant\n'+(modelProfile==='qwen35'?'<think>\n\n</think>\n\n':'');
        if(cancelRequested)return null;
        const result=await JKEngine.generate({prompt,maxTokens:120,modelProfile});
        if(cancelRequested||result.cancelled)return null;
        let answer=cleanJKText(String(result.text||'').replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/<think>[\s\S]*$/gi,'').replace(/<\/?think>/gi,'').split('<|im_end|>')[0],2000);
        if(!answer)throw new Error('JK did not generate a reply.');
        if(result.finishReason==='limit')answer=answer.match(/^[\s\S]*[.!?…](?=\s|$)/)?.[0]||answer+'…';
        if(/\b(?:I(?: have|'ve)?|already)\s+(?:saved|deleted|created|changed|updated|scheduled|added|opened|restored|sent)\b/i.test(answer))answer='I have not changed any app data. To manage your records, switch JK to Spanish.';
        await saveJKEnglishMessage('assistant',answer);
        return {text:answer};
    }finally{setBusy(false);scheduleRelease();}
}

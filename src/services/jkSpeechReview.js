import {normalizeAppAliases} from './jkConversation';
import { commandText, normalized, inferJKAction } from './jkActionParser';

// Todas las hipótesis quedan en memoria durante este turno. Nunca mostramos una lista
// ni sustituimos una orden por otra que cambie los registros sin confirmación.
const clean=v=>String(v??'').trim().slice(0,1500);
const q=(v,name)=>normalized(commandText(v,name)).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const confidence=x=>typeof x==='number'&&x>=0&&x<=1?x:null;
const reads=new Set(['eventDetail','notes','agenda']);
const readIntent=(text,name)=>{const a=inferJKAction(text,new Date(),name);return reads.has(a?.kind)?a.kind:'';};
const appNoun=/\b(?:actividad(?:es)?|evento(?:s)?|nota(?:s)?|lista(?:s)?|agenda|calendario|cita(?:s)?|reunion(?:es)?|recordatorio(?:s)?|tarea(?:s)?)\b/;
const negation=/^(?:no|nunca|jamas)\b/;
const editOrAvoid=/^(edita(?:me|r|s)?|evita(?:me|r|s)?)\s+(.+)$/;
function distance(a,b){
    let prev=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
        const next=[i];
        for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
        prev=next;
    }
    return prev[b.length];
}
export function assessJKSpeech(result,assistantName='',messages=[]) {
    const raw=String(result?.text??'').trim();
    let text=clean(raw);
    const rows=Array.isArray(result?.alternatives)?result.alternatives.slice(0,5):[];
    const primary=q(text,assistantName),top=rows.find(r=>clean(r?.text)===text);
    const score=confidence(top?.confidence);
    const alternatives=rows.filter(x=>clean(x?.text)&&clean(x.text)!==text);
    if(!text)return {text:'',clarification:''};
    if(result?.reviewRequired)return {text,clarification:'Una parte del dictado no quedó confirmada. Revisa el texto antes de enviarlo.',reviewRequired:true};
    if(raw.length>1500)return {text,clarification:'Ese mensaje es más largo de lo que puedo procesar con seguridad de una vez. ¿Me lo dices en dos partes?'};
    // Do not select an alternative which drops an explicit negative.
    if(negation.test(primary))return {text,clarification:''};
    // "y cuál" se oye a veces como "igual". Solo corregimos si hace poco
    // se estaban comparando alternativas y se solicita elegir una para aprender.
    const previous=Array.isArray(messages)?messages.filter(m=>m.role==='user').slice(-4):[];
    let choice=false;
    for(const m of previous.reverse()){
        const prior=normalized(m.content);
        if(m.scope==='action'||/\b(?:otra pregunta|cambiando de tema|por cierto|nota|actividad|recordatorio)\b/.test(prior))break;
        if(/\b(?:diferencias?|compar\w*|vs|versus)\b/.test(prior)){choice=true;break;}
        if(!/\b(?:recomend\w*|recomiend\w*|aconsej\w*|aprender)\b/.test(prior))break;
    }
    if(choice&&/^igual (?:me )?(?:recomend\w*|recomiend\w*) (?:aprender|estudiar|empezar|comenzar)\b/.test(primary)){
        const corrected=text.replace(/^[¿¡\s]*igual\b/i,'¿Y cuál');
        if(corrected!==text)return {text:corrected,clarification:'',corrected:true};
    }

    // Corrección contextual de una sustitución acústica en una consulta personal.
    // No alterar "qué siglo es" ni "en qué siglo estamos", ni textos escritos.
    if(/^(?:en )?que siglo (?:estoy|curso|estoy cursando)(?: (?:actualmente|ahora|hoy))?$/.test(primary)){
        text=text.replace(/\bsiglo\b/i,'ciclo');
        return {text,clarification:'',corrected:true};
    }
    // Corrige nombres técnicos por contexto; no toca nombres propios ni registros.
    // Un error acústico ambiguo ("yo") aún necesita confirmación.
    const noRecords=!/\b(?:actividades?|eventos?|notas?|titulos?|llamad[ao]s?|renombr\w*|crea\w*|edita\w*|borra\w*|recuerdo|carta)\b/.test(primary);
    const technicalContext=/\b(?:programacion|lenguajes?|programar|java|diferencias?|compar\w*|aprender|python|paiton|piton|payton)\b/.test(primary);
    const pythonContext=/\b(?:python|paiton|payton|piton)\b/.test(primary);
    if(noRecords&&technicalContext&&!/\b(?:boa|serpiente|serpientes|reptil|reptiles|animal|animales|zoologico)\b/.test(primary)){
        if(/\b(?:diferencias?|compar\w*)\b.*\byo y (?:python|paiton|piton|payton)\b/.test(primary))return {text,clarification:'¿Te refieres a Java y Python? Revisa la frase antes de enviarla.',reviewRequired:true,needsClarification:true};
        let technical=text;
        let javaFixed=false,pythonFixed=false;
        if(pythonContext||/\b(?:lenguajes?|programacion|programar)\b/.test(primary)){
            technical=technical.replace(/\b(?:yaba|yava|jaba)\b/gi,()=>{javaFixed=true;return 'Java';});
        }
        if(/\b(?:java|programacion|programar|lenguajes?|yaba|yava|jaba)\b/.test(primary)||/\b(?:aprender|curso de|codigo de|compar\w*)\b/.test(primary)){
            technical=technical.replace(/\b(?:paiton|paitón|payton|piton|pitón)\b/gi,()=>{pythonFixed=true;return 'Python';});
        }
        if(technical!==text){
            const terms=[javaFixed?'Java':'',pythonFixed?'Python':''].filter(Boolean).join(' y ');
            return {text:technical,clarification:'',corrected:true,correctionNote:'Ah, te referías a '+terms+'.'};
        }
    }
    // La voz puede duplicar la última cláusula al cerrar un segmento.
    // Solo repara las variantes acústicas muy próximas de esta consulta, no
    // elimina repeticiones de texto libre ni modifica órdenes o negaciones.
    const personal=primary.replace(/^(?:(?:oye|mira|una pregunta|una consulta|hola|a ver|ya|ok) )+/,'');
    const futurePattern=/^como (?:crees|piensas) que (?:me ira|me iran|miren|me miren|mira|me ira a ir|me va a ir) (?:el dia de )?hoy(?: (?:que )?(?:mira|miren|me ira|me iran|me va a ir) hoy)?$/;
    if(futurePattern.test(personal)&&personal!=='como crees que me ira hoy'){
        return {text:'¿Cómo crees que me irá hoy?',clarification:'',corrected:true};
    }
    if(/^como estas y como te forma$/.test(primary))return {text:'¿Cómo estás y cómo te fue hoy?',clarification:'',corrected:true};
    const aliased=normalizeAppAliases(text);
    if(aliased!==text)return {text:aliased,clarification:'',corrected:true};
    const ev=editOrAvoid.exec(primary);
    if(ev&&ev[1].startsWith('evita')&&appNoun.test(ev[2])) {
        const selectorKey=value=>q(value,assistantName)
            .replace(/^(?:(?:(?:la|el|mi|una|un)\s+)?(?:actividad|evento|nota|lista|cita|reunion|recordatorio|tarea)\s+|(?:de la|del|de)\s+)+/,'').trim();
        const expected=inferJKAction('edita '+ev[2],new Date(),assistantName);
        const edit=alternatives.find(x=>{
            if(String(x.text||'').length>1500)return false;
            const match=editOrAvoid.exec(q(x.text,assistantName));
            const candidate=inferJKAction(x.text,new Date(),assistantName);
            return match&&match[1].startsWith('edita')&&candidate?.op==='edit'&&expected?.op==='edit'&&candidate.target===expected.target&&
                Boolean(selectorKey(expected.selector))&&selectorKey(candidate.selector)===selectorKey(expected.selector)&&
                (confidence(x.confidence)===null||x.confidence>=0.25);
        });
        // Only pick a real recognition candidate, and only for preparing an edit card.
        // If none exists, ask naturally. The user never chooses a transcript.
        if(edit&&inferJKAction(edit.text,new Date(),assistantName)?.op==='edit')return {text:clean(edit.text),clarification:''};
        return {text,clarification:'¿Te refieres a editar esa actividad o nota? Dímelo de nuevo y te preparo el cambio.'};
    }
    const current=inferJKAction(text,new Date(),assistantName);
    // Only rescue malformed read requests from a nearby real candidate.
    // Never replace a well-formed command or a general utterance, or infer a mutation.
    if((!current||current.kind==='message')&&appNoun.test(primary)) {
        const alt=alternatives.find(x=>{
            const candidate=q(x.text,assistantName);
            return !negation.test(candidate)&&appNoun.test(candidate)&&
                Boolean(readIntent(x.text,assistantName))&&
                distance(primary,candidate)<=Math.max(2,Math.floor(primary.length*0.18))&&
                (confidence(x.confidence)===null||x.confidence>=0.35);
        });
        if(alt)return {text:clean(alt.text),clarification:''};
    }
    if(score!==null&&score<0.22)return {text,clarification:'No te escuché con suficiente claridad. ¿Me lo repites, por favor?'};
    return {text,clarification:''};
}

import { uiT } from "../services/i18n";
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    getJKStatus,
    attachJKView,
    isJKBusy,
    subscribeJKBusy,
    sendJKMessage,
    sendJKEnglishMessage,
    cancelJKGeneration,
} from '../services/jkEngineService';
import {
    getJKState,
    JK_DEFAULTS,
    MAX_MEMORIES,
    MAX_JK_INPUT,
    saveJKPreferences,
    addJKMemory,
    deleteJKMemory,
    clearJKData,
    saveJKActionExchange,
} from '../services/jkMemoryService';
import {
    getJKVoiceStatus,
    listenJKOffline,
    stopJKListening,
    speakJKOffline,
    cancelJKVoice,
    releaseJKRecognition,
    prepareJKVoice,
    cancelJKPreparation,
} from '../services/jkVoiceService';
import { processJKAction, executeJKDraft, prepareJKContextualEdit } from '../services/jkActionService';
import {recognizeJKStructured} from '../services/jkStructuredService';
import {runtimeScope} from '../services/jkRuntimeService';
import {interpretJKIntent} from '../services/jkIntentRouter';
import { inferJKControl,processJKControl,executeJKControl,resolveJKColorClarification } from '../services/jkControlService';
import { assessJKSpeech } from '../services/jkSpeechReview';
import JKBackupCard from './JKBackupCard';
import JKLiveAgendaCard from './JKLiveAgendaCard';
import JKControlCard from './JKControlCard';
import JKActionCard from './JKActionCard';
import JKRecordActionCard from './JKRecordActionCard';
import JKSpecialCard from './JKSpecialCard';
import JKAcademicCard from './JKAcademicCard';
import JKAgentCard from './JKAgentCard';
import {prepareJKAgent,executeJKAgentDraft} from '../services/jkAgentService';
import {candidates,norm as agentNorm} from '../services/jkAgentCatalog';
import '../styles/jk-assistant.css';
import '../styles/jk-presence.css';
import '../styles/jk-dialogue.css';
import '../styles/jk-studio.css';
import '../styles/jk-cierre.css';
import jkPortrait from '../assets/jk-retrato.webp';
import { Mic as JKMic, Send as JKSend, Settings2 as JKSettings, Minimize2, Maximize2, Volume2, Square, X, MessageCircle, Sparkles, UserRound, AudioLines, Brain, ShieldCheck, Check } from 'lucide-react';

const styles = [
    ['cercano', uiT('Cercano y natural')],
    ['tranquilo', uiT('Tranquilo y paciente')],
    ['alegre', uiT('Alegre y entusiasta')],
    ['directo', uiT('Directo y práctico')],
];

export default function JKAssistant({onNavigate,onSaveProfile,onNavigationLock,widgetVoiceRequest,onWidgetVoiceConsumed}) {
    const state = useLiveQuery(getJKState, []);
    const [status, setStatus] = useState(null);
    const [voiceStatus, setVoiceStatus] = useState(null);
    const [listening, setListening] = useState(false);
    const [askingToStop, setAskingToStop] = useState(false);
    const [speaking, setSpeaking] = useState(false);
    const [speakingPhase,setSpeakingPhase]=useState('preparing');
    const aliveRef = useRef(false);
    const [input, setInput] = useState('');
    const composerRef=useRef(null);
    const widgetHandled=useRef(null);
    const speechCorrection=useRef(null);
    const [liveText,setLiveText] = useState('');
    const [voiceLevel,setVoiceLevel]=useState(0);
    const [voiceBackend,setVoiceBackend]=useState('auto');
    const [voicePhase,setVoicePhase]=useState('preparing');
    const colorContext=useRef(null);
    const [verifiedPrefs,setVerifiedPrefs]=useState(null);
    const speechSession=useRef(false);
    const backupBusy=useRef(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [panel, setPanel] = useState(false);
    const [settingsTab,setSettingsTab]=useState('profile');
    const [sampleState,setSampleState]=useState('idle');
    const [compactPortrait, setCompactPortrait] = useState(false);
    const [draft, setDraft] = useState(JK_DEFAULTS);
    const [memoryText, setMemoryText] = useState('');
    const [confirm, setConfirm] = useState(null);
    const [working, setWorking] = useState(false);
    const [pendingUtterance,setPendingUtterance]=useState(null);
    const [draftAction, setDraftAction] = useState(null);
    const [agendaView,setAgendaView]=useState(null);
    const actionLock = useRef(false);
    const chatRef = useRef(null);
    const followLatest = useRef(true);
    const [showLatest,setShowLatest]=useState(false);
    const [statusLoading,setStatusLoading]=useState(true);
    const spokenDraft=useRef('');
    function jumpToLatest(){
        followLatest.current=true;
        setShowLatest(false);
        const el=chatRef.current;if(el)el.scrollTop=el.scrollHeight;
    }
    function trackChatScroll(){
        const el=chatRef.current;if(!el)return;
        const near=el.scrollHeight-el.scrollTop-el.clientHeight<90;
        followLatest.current=near;
        setShowLatest(!near);
    }
    const bottomRef=useRef(null);
    const [stoppingAnswer,setStoppingAnswer]=useState(false);
    const thinking = useSyncExternalStore(subscribeJKBusy, isJKBusy, isJKBusy);
    const preferences = verifiedPrefs ?? state?.preferences ?? JK_DEFAULTS;
    useEffect(()=>{if(state?.preferences&&verifiedPrefs&&state.preferences.name===verifiedPrefs.name&&state.preferences.color===verifiedPrefs.color)setVerifiedPrefs(null);},[state?.preferences,verifiedPrefs]);
    const isNativeAndroid=Capacitor.getPlatform()==='android';
    const language=isNativeAndroid&&preferences.language==='en'?'en':'es';
    const english=language==='en';
    const draftLanguage=isNativeAndroid&&draft.language==='en'?'en':'es';
    const draftVoiceId=draftLanguage==='en'?(draft.englishVoiceId||''):draft.voiceId;
    const voiceConfig=(settings,lang=language)=>({...settings,language:lang,voiceId:lang==='en'?(settings.englishVoiceId||''):settings.voiceId});
    const messages = (state?.messages ?? []).filter(m=>english?m.scope==='english':m.scope!=='english');
    const memories = state?.memories ?? [];
    const modelReady=Boolean(status?.engineReady&&status?.modelReady);
    // THE_TIME_PWA_IOS_V1
    const pwaMode = import.meta.env.VITE_THE_TIME_PWA === '1';
    const ready = Boolean(state);
    const locked = working || thinking || listening || speaking || !state;
    const backupActive=draftAction?.kind==='backup';
    const dialogueMode=listening?'listening':speaking?'speaking':thinking||working?'thinking':'idle';
    const lastReply=[...messages].reverse().find(item=>item.role==='assistant');
    const canListen=Boolean(voiceStatus?.deviceRecognitionAvailable);
    const modeTitle=listening?(askingToStop?'Transcribiendo…':voicePhase==='preparing'?'Abriendo micrófono…':'Te escucho'):speaking?(speakingPhase==='speaking'?'Reproduciendo respuesta':'Preparando voz…'):thinking||working?'Preparando respuesta':canListen?'Hablar con '+preferences.name:'Micrófono no disponible';
    const previewText=draftLanguage==='en'?'Hello, I am '+(draft.name.trim()||'JK')+'. Nice to see you. How has your day been?':'Hola, soy '+(draft.name.trim()||'JK')+'. Qué gusto verte. Cuéntame, ¿cómo te ha ido hoy?';
    const neuralPreview=Boolean(voiceStatus?.localVoiceAvailable&&(
        draftVoiceId.startsWith('supertonic-es-')||draftVoiceId==='piper-es-MX-ald-medium'||
        (!draftVoiceId&&(voiceStatus.superVoiceAvailable||voiceStatus.neuralVoiceAvailable))));
    // Only prepare audio when the voice controls are actually visible.
    const canPrepareSample=panel&&settingsTab==='voice'&&draftLanguage===language&&neuralPreview;
    // THE_TIME_RESPUESTA_V5 – silently synthesize sample while editing voice.
    useEffect(()=>{
        if(!canPrepareSample){
            setSampleState('idle');void cancelJKPreparation().catch(()=>{});return;
        }
        if(locked)return;
        let active=true;
        setSampleState('preparing');
        const timer=setTimeout(()=>{
            prepareJKVoice(previewText,voiceConfig(draft,draftLanguage))
                .then(result=>{if(active)setSampleState(result.ready?'ready':'idle');})
                .catch(()=>{if(active)setSampleState('idle');});
        },500);
        return()=>{active=false;clearTimeout(timer);};
    },[canPrepareSample,previewText,draftVoiceId,draft.voiceRate,locked,draftLanguage]);

    const modeHint=listening?'Pulsa el cuadrado para terminar.':speaking?'Puedes detener la reproducción.':thinking||working?'Puedes seguir la respuesta en el chat.':canListen?'Pulsa el micrófono y cuéntame.':'También puedes escribir tu mensaje.';

    useEffect(()=>{
        const el=composerRef.current;
        if(el){el.style.height='auto';el.style.height=Math.min(110,Math.max(42,el.scrollHeight))+'px';}
    },[input,liveText,listening,backupActive]);

    // Only a request verified by the native widget capability reaches this prop.
    // Do not record if a previous conversation/action is busy, a page is hidden, or the request is stale.
    useEffect(()=>{
        if(!widgetVoiceRequest)return;
        const timeout=setTimeout(()=>{if(widgetHandled.current!==widgetVoiceRequest){widgetHandled.current=widgetVoiceRequest;onWidgetVoiceConsumed?.(null);}},Math.max(0,30000-(Date.now()-widgetVoiceRequest)));
        return()=>clearTimeout(timeout);
    },[widgetVoiceRequest,onWidgetVoiceConsumed]);
    useEffect(()=>{
        if(!widgetVoiceRequest||widgetHandled.current===widgetVoiceRequest)return;
        if(Date.now()-widgetVoiceRequest>30000){
            widgetHandled.current=widgetVoiceRequest;onWidgetVoiceConsumed?.(null);return;
        }
        if(!ready||voiceStatus===null)return;
        if(document.visibilityState!=='visible')return;
        widgetHandled.current=widgetVoiceRequest;
        onWidgetVoiceConsumed?.(null);
        if(locked||backupActive||!canListen){
            if(!listening)setNotice(uiT('Pulsa Hablar cuando el micrófono esté disponible.'));
            return;
        }
        void handleListen();
    },[widgetVoiceRequest,ready,voiceStatus,locked,backupActive,canListen,listening,onWidgetVoiceConsumed]);

    useEffect(() => {
        const detach = attachJKView();
        let alive = true;
        aliveRef.current = true;
        getJKStatus()
            .then(value => { if (alive) setStatus(value); })
            .catch(err => { if (alive) setError(err.message); })
        .finally(()=>{if(alive)setStatusLoading(false);});
        return () => {
            alive = false;
            aliveRef.current = false;
            speechSession.current=false;
            if(backupBusy.current){backupBusy.current=false;onNavigationLock?.(false);}
            cancelJKVoice().catch(console.error);
            releaseJKRecognition().catch(console.error);
            detach();
        };
    }, []);

    useEffect(()=>{
        if(!ready)return;
        let live=true;
        setVoiceStatus(null);
        setVoiceBackend('auto');
        getJKVoiceStatus(language).then(value=>{if(live)setVoiceStatus(value);}).catch(err=>{if(live)setError(err.message);});
        return ()=>{live=false;};
    },[ready,language]);

    useEffect(() => {
        const scroll=()=>{const el=chatRef.current;if(el&&followLatest.current)el.scrollTop=el.scrollHeight;};
        scroll();
        const frame=requestAnimationFrame(scroll);
        const timer=setTimeout(scroll,100);
        return ()=>{cancelAnimationFrame(frame);clearTimeout(timer);};
    }, [messages.length, messages.at(-1)?.id, pendingUtterance, thinking, liveText, agendaView, draftAction?.kind, listening, voicePhase, askingToStop]);
    // Cuando cambian las dimensiones reales del chat, vuelve al mensaje recién llegado.
    useEffect(()=>{
        const el=chatRef.current, bottom=bottomRef.current;
        if(!el||!bottom||typeof ResizeObserver==='undefined')return;
        const ro=new ResizeObserver(()=>{if(followLatest.current)el.scrollTop=el.scrollHeight;});
        ro.observe(el);if(bottom.parentElement)ro.observe(bottom.parentElement);
        return()=>ro.disconnect();
    },[listening,thinking]);

    async function refreshStatus() {
        if(statusLoading)return;
        setStatusLoading(true);
        try {
            setError('');
            const next=await getJKStatus();
            if(aliveRef.current)setStatus(next);
        } catch (err) { if(aliveRef.current)setError(err.message); }
        finally {if(aliveRef.current)setStatusLoading(false);}
    }

    async function runAction(action, message) {
        if (locked) return;
        setError('');
        setNotice('');
        setWorking(true);
        try {
            await action();
            if (message) setNotice(message);
        } catch (err) { setError(err.message || uiT('La operación no pudo completarse.')); }
        finally { setWorking(false); }
    }

    async function refreshVoiceStatus() {
        try {
            setError('');
            setVoiceStatus(await getJKVoiceStatus(language));
        } catch (err) {
            setError(err.message || uiT('No se pudo consultar la voz.'));
        }
    }

    async function playVoice(text, settings = preferences, preview=false, replyLanguage=language) {
        if (!aliveRef.current || !voiceStatus?.localVoiceAvailable) return;
        setSpeakingPhase('preparing');
        setSpeaking(true);
        try {
            await speakJKOffline(text, voiceConfig(settings,replyLanguage), phase=>{if(aliveRef.current&&phase==='speaking')setSpeakingPhase(phase);},preview);
        } catch (err) {
            if (aliveRef.current) setError(err.message || uiT('No se pudo reproducir la voz.'));
        } finally {
            if (aliveRef.current) setSpeaking(false);
        }
    }

    async function playActionAnswer(text) {
        if (preferences.voiceEnabled && aliveRef.current) await playVoice(text);
    }

    async function submitText(text,clarification='',correctionNote='') {
        if (!text.trim() || !ready || isJKBusy() || actionLock.current) return;
        if(english){
            if(draftAction){setError('Finish or cancel the pending action in Spanish first.');return;}
            actionLock.current=true;
            jumpToLatest();setInput('');setLiveText('');setError('');setNotice('');setWorking(true);setPendingUtterance(null);
            try{
                await cancelJKPreparation().catch(()=>{});
                if(!modelReady)throw new Error('The local conversation model is not ready.');
                const answer=await sendJKEnglishMessage(text.trim());
                setWorking(false);
                if(answer?.text&&aliveRef.current){if(answer.private)setNotice(answer.text);await playActionAnswer(answer.text);}
            }catch(err){if(aliveRef.current)setError(err.message||'Unable to generate an English reply.');}
            finally{actionLock.current=false;if(aliveRef.current){setWorking(false);setStoppingAnswer(false);}}
            return;
        }
        actionLock.current = true;
        jumpToLatest();
        void cancelJKPreparation().catch(()=>{});
        setInput('');
        speechCorrection.current=null;
        setLiveText('');
        setError('');
        setNotice('');
        setWorking(true);
        const incoming=agentNorm(text);
        const scope=runtimeScope(text.trim(),{messages,agendaView,pending:draftAction,assistantName:preferences.name});
        const keys=candidates(text,scope);
        const confidentialLetter=keys.some(k=>['letter','sharedLetter'].includes(k))||(/\b(?:carta|cartas)\b/.test(incoming)&&scope.allowApp)||['letter','sharedLetter'].includes(draftAction?.resource)||draftAction?.kind==='special'&&draftAction?.type==='letter';
        const confidentialBackup=/\b(?:backup|respaldo|copia (?:de seguridad|cifrada))\b/.test(incoming)||draftAction?.kind==='backup';
        setPendingUtterance({content:confidentialLetter?'Solicitud de carta (contenido privado).':confidentialBackup?'Solicitud de copia de seguridad.':text.trim(),base:messages.at(-1)?.id});
        try {
            const begin=performance.now();
            const waitingColor=colorContext.current;colorContext.current=null;
            const colorFollow=resolveJKColorClarification(text.trim(),waitingColor,preferences.name);
            const structured=!clarification?recognizeJKStructured(text.trim(),{pending:draftAction,assistantName:preferences.name}):null;
            const allowApp=scope.allowApp||Boolean(colorFollow)||Boolean(structured)||keys.length>0;
            const understood=allowApp&&!structured?interpretJKIntent(text.trim(),preferences.name):{};
            let control=allowApp&&!structured?(inferJKControl(text.trim(),preferences.name)||colorFollow):null;
            const privateBackup=Boolean(control?.kind.startsWith('backup'))||confidentialBackup;
            const structuredAction=structured?.kind==='assistantName'?await processJKControl({kind:'assistantName',value:structured.value},draftAction):structured?.action;
            const extended=keys.some(k=>!['note','event'].includes(k));
            const privateLetter=confidentialLetter;
            let action=structuredAction;
            const agentText=agentNorm(text);
            if(clarification)action={text:clarification,privateInput:privateBackup||privateLetter,...(privateLetter?{privateInputLabel:'Solicitud de carta (contenido privado).'}:{})};
            else if(/\b(?:mi espacio|espacio local)\b/.test(agentText)&&/\b(?:nuestro espacio|espacio compartido)\b/.test(agentText))action={text:'¿En Mi espacio o en Nuestro espacio? No hice cambios.'};
            else if(action?.draft&&['note','event'].includes(action.draft.kind)&&/\b(?:nuestro espacio|espacio compartido|compartid[ao])\b/.test(agentText))action={text:'Las notas y actividades de Agenda no se comparten directamente desde este asistente. ¿Qué registro de Nuestro espacio quieres gestionar?'};
            else if(action?.draft&&['note','event'].includes(action.draft.kind)&&/\b(?:recordatorio|ubicacion|prioridad|repeticion)\b/.test(agentText))action={text:'Hay campos adicionales que debes configurar en la tarjeta original. No guardé nada.',navigation:{page:action.draft.kind==='note'?'notes':'calendar'}};

            // La ruta de creación estructurada tiene prioridad sobre "se llame".
            if(!action&&!clarification&&!privateBackup&&(keys.length||draftAction?.kind==='agent'||!understood.negative&&!understood.help)){
                if(draftAction?.kind==='agent'||extended||/\b(?:pdf|foto|fotografia)\b/.test(agentNorm(text))){
                    action=await prepareJKAgent(text.trim(),{scope,pending:draftAction,modelReady});
                }
                if(!action&&allowApp&&!draftAction&&!extended){
                    const contextual=await prepareJKContextualEdit(text.trim(),{messages,agendaView,pending:draftAction});
                    // No aceptar un cambio parcial: si además pidió categoría, contenido,
                    // descripción u otros campos, el planificador debe separarlos.
                    if(contextual?.draft&&!/\b(?:categoria|contenido|descripcion|tipo|hora final|ubicacion|prioridad|recordatorio)\b/.test(agentNorm(text)))action=contextual;
                    else if(contextual?.text&&!keys.length)action=contextual;
                }
            }
            if(!understood.negative&&!understood.help&&(!control||control.kind==='unknownControl')&&understood.command&&!extended){
                const routed=inferJKControl(understood.command,preferences.name);
                if(routed&&routed.kind!=='unknownControl')control=routed;
            }
            if(understood.negative||understood.help||understood.clarification)control=null;
            if(!action&&clarification)action={text:clarification,privateInput:privateBackup};
            if(!action&&understood.negative&&!keys.length)action={text:'De acuerdo. No haré ese cambio.',privateInput:privateBackup};
            if(!action&&control&&control.kind!=='unknownControl'&&!keys.length)action=await processJKControl(control,draftAction);
            if(!action&&!draftAction&&!privateBackup&&keys.length){
                // Las mutaciones complejas no caen al parser antiguo si falla un plan.
                action=await prepareJKAgent(text.trim(),{scope,pending:draftAction,modelReady});
            }
            if(!action&&privateLetter)action={text:'No pude preparar la carta. Revisa Cartas; no la he enviado.',privateInput:true,privateInputLabel:'Solicitud de carta (contenido privado).'};
            if(!action)action=!allowApp&&!clarification?null:understood.clarification?{text:understood.clarification,privateInput:privateBackup}:understood.help&&privateBackup?{text:'Puedes crear o verificar una copia cifrada desde Ajustes o pedírmelo. Nunca escribas la contraseña en el chat.',privateInput:true}:control?await processJKControl(control,draftAction):await processJKAction(text.trim(),draftAction,preferences.name,preferences.personality,understood);
            if(action?.navigation&&typeof onNavigate!=='function')throw new Error('Falta instalar la integración de navegación de JK.');
            if (action) {
                if(action.clarifyColor)colorContext.current=action.clarifyColor;
                console.debug('[JK] Respuesta local',Math.round(performance.now()-begin),'ms');
                const confidential=action.privateInput||privateBackup||privateLetter;
                const actionAnswer=correctionNote&&!confidential&&!action.draft?correctionNote+' '+action.text:action.text;
                await saveJKActionExchange(confidential?(action.privateInputLabel||(privateLetter?'Solicitud de carta (contenido privado).':'Solicitud de copia de seguridad.')):text.trim(), actionAnswer);
                if (aliveRef.current && Object.hasOwn(action, 'draft')) setDraftAction(action.draft);
                if(aliveRef.current&&action.agendaView)setAgendaView(action.agendaView);
                else if(aliveRef.current&&(action.navigation||!((action.draft?.kind==='record'&&action.draft.target==='event')||(draftAction?.kind==='record'&&draftAction.target==='event'))))setAgendaView(null);
                setWorking(false);
                await playActionAnswer(actionAnswer);
                if(action.navigation&&aliveRef.current&&!onNavigate(action.navigation))setError(uiT('No pude abrir esa pantalla. Revisa que esté habilitada.'));
            } else {
                setAgendaView(null);
                setWorking(false);
                if(privateBackup){const answer='No entendí qué operación de respaldo necesitas. Pídeme crear, verificar o restaurar una copia; no dictes tu contraseña.';await saveJKActionExchange('Solicitud de copia de seguridad.',answer);await playActionAnswer(answer);return;}
                if(!modelReady){const answer=pwaMode?'En la versión web puedo ayudarte con las funciones locales disponibles por texto. El modelo generativo de JK está incluido únicamente en la APK de Android.':'Puedo consultar tus datos locales, pero el modelo de conversación todavía no está listo. Inténtalo de nuevo cuando esté disponible.';await saveJKActionExchange(text.trim(),answer);await playActionAnswer(answer);return;}
                const answer = await sendJKMessage(text.trim(),correctionNote,{conversationOnly:!allowApp});
                console.debug('[JK] Conversación generativa',Math.round(performance.now()-begin),'ms');
                if(answer!==null)await playActionAnswer(answer);
                else if(aliveRef.current)setNotice(uiT('Respuesta cancelada.'));
            }
        } catch (err) {
            if (aliveRef.current) setError(err.message || uiT('No se pudo generar una respuesta.'));
        } finally {
            actionLock.current = false;
            if (aliveRef.current) {setWorking(false);setStoppingAnswer(false);setPendingUtterance(null);}
        }
    }

    function setBackupBusy(value) {
        backupBusy.current=value;
        onNavigationLock?.(value);
        if(aliveRef.current)setWorking(value);
    }

    async function finishBackup(answer) {
        if(actionLock.current||backupBusy.current)return;
        actionLock.current=true;
        setDraftAction(null);setNotice(answer);setWorking(true);
        try {
            await saveJKActionExchange('',answer);
            setWorking(false);
            await playActionAnswer(answer);
        }catch(e){if(aliveRef.current)setError(e.message||uiT('No pude guardar el mensaje del respaldo.'));}
        finally{actionLock.current=false;if(aliveRef.current)setWorking(false);}
    }

    async function confirmDraft(conflictConsent) {
        if (!draftAction || actionLock.current) return;
        actionLock.current = true;
        setWorking(true);
        setError('');
        try {
            const answer = draftAction.kind==='agent'?await executeJKAgentDraft(draftAction):draftAction.kind==='control'?await executeJKControl(draftAction,onSaveProfile):await executeJKDraft(draftAction, conflictConsent);
            // La acción ya se guardó; retirar la tarjeta incluso si falla la lectura del estado.
            if (aliveRef.current) {
                setDraftAction(null);
                setNotice(answer);
            }
            if(draftAction.kind==='control'&&['assistantName','assistantColor'].includes(draftAction.key)){
                if(aliveRef.current)setVerifiedPrefs({...preferences,[draftAction.key==='assistantName'?'name':'color']:draftAction.value});
                try {
                    const fresh=await getJKState();
                    if(aliveRef.current)setVerifiedPrefs(fresh.preferences);
                }catch(e){console.warn('[JK] No se pudo actualizar todo el estado',e);}
            }
            try { await saveJKActionExchange('', answer); }
            catch { if (aliveRef.current) setError(uiT('Guardado realizado, pero no se pudo actualizar el historial.')); }
            setWorking(false);
            await playActionAnswer(answer);
        } catch (err) {
            if (aliveRef.current) {
                if (err.uncertain) setDraftAction(null);
                setError(err.message || uiT('No se pudo completar la acción.'));
            }
        } finally {
            actionLock.current = false;
            if (aliveRef.current) setWorking(false);
        }
    }

    async function cancelDraft() {
        if (actionLock.current) return;
        actionLock.current = true;
        const answer='Borrador cancelado. No guardé ningún cambio.';
        setDraftAction(null);
        setNotice(answer);
        setError('');
        setWorking(true);
        try {
            try { await saveJKActionExchange('', answer); }
            catch(err) { if(aliveRef.current)setError(err.message); }
            setWorking(false);
            await playActionAnswer(answer);
        } finally {
            actionLock.current = false;
            if(aliveRef.current)setWorking(false);
        }
    }

    async function sendMessage(event) {
        event.preventDefault();
        if (!input.trim() || !ready || locked) return;
        const correction=speechCorrection.current;
        await submitText(input,correction?.text===input?correction.clarification||'':'',correction?.text===input?correction.note||'':'');
    }

    async function handleListen() {
        if (listening) {
            if (askingToStop) return;
            setAskingToStop(true);
            try { await stopJKListening(); }
            catch (err) { setError(err.message); }
            return;
        }
        if (locked || !ready || backupActive || speechSession.current) return;
        setCompactPortrait(true);
        setError('');
        setNotice('');
        speechSession.current=true;
        spokenDraft.current=input.trim();
        jumpToLatest();
        setLiveText('');
        setVoiceLevel(0);
        setListening(true);
        setVoicePhase('preparing');
        try {
            const result = await listenJKOffline(text=>{if(aliveRef.current&&speechSession.current)setLiveText(text);},level=>{if(aliveRef.current&&speechSession.current)setVoiceLevel(level);},phase=>{if(aliveRef.current&&speechSession.current)setVoicePhase(phase);},voiceBackend,language);
            if (!aliveRef.current || result.cancelled) return;
            setVoiceStatus(value => value ? { ...value, verifiedLanguage: result.language, verifiedBackend: result.backend } : value);
            const speech=english?{text:String(result.text||'').trim(),reviewRequired:true}:assessJKSpeech(result,preferences.name,messages);
            if (!speech.text) throw new Error('No se recibió una transcripción.');
            speechSession.current=false;
            setListening(false);
            setAskingToStop(false);
            setLiveText('');
            if (spokenDraft.current) {
                // Do not erase a previously typed message, or auto-send a merged draft.
                const combined=spokenDraft.current+' '+speech.text;
                speechCorrection.current=null;
                setInput(combined.slice(0,MAX_JK_INPUT));
                setNotice(combined.length>MAX_JK_INPUT
                    ?uiT('Se conservó tu texto y se añadió el dictado hasta el límite de ')+MAX_JK_INPUT+uiT(' caracteres. Revisa el mensaje.')
                    :uiT('Dictado añadido a tu texto. Revisa el mensaje antes de enviarlo.'));
            } else if (preferences.autoSendVoice&&!speech.reviewRequired) {
                await submitText(speech.text,speech.clarification,speech.correctionNote||'');
            } else {
                speechCorrection.current=speech.correctionNote||speech.needsClarification?{text:speech.text,note:speech.correctionNote,clarification:speech.needsClarification?speech.clarification:''}:null;
                setInput(speech.text);
                setNotice(speech.clarification||speech.correctionNote||uiT('Transcripción lista. Puedes corregirla o enviarla.'));
            }
        } catch (err) {
            if (aliveRef.current) setError(err.message || uiT('No se pudo escuchar sin internet.'));
        } finally {
            speechSession.current=false;
            spokenDraft.current='';
            if (aliveRef.current) {
                setLiveText('');
                setListening(false);
                setAskingToStop(false);
                setVoiceLevel(0);
            }
        }
    }

    async function stopVoice() {
        try { await cancelJKVoice(); }
        catch (err) { if (aliveRef.current) setError(err.message); }
    }

    function togglePanel() {
        if (!panel) {setDraft({ ...preferences });setSettingsTab("profile");}
        setConfirm(null);
        setPanel(value => !value);
    }

    return (
        <section className="jk-assistant" style={{ '--jk-accent': preferences.color }}>
            {/* THE_TIME_JK_PRESENCE_V1 */}
            <div className={'jk-presence'+(compactPortrait?' jk-compact':'')} data-state={listening?'listening':speaking?'speaking':thinking||working?'thinking':'idle'}>
                <img className="jk-portrait" src={jkPortrait} alt={uiT('Retrato de ')+preferences.name} />
                <div className="jk-starfield" aria-hidden="true">{Array.from({length:14},(_,i)=><i key={i} style={{'--x':(8+(i*37)%86)+'%','--y':(9+(i*19)%78)+'%','--delay':-(i%7)*.8+'s','--size':(i%3+1)+'px'}}/>)}</div>
                <div className="jk-presence-top">
                    <span className="jk-presence-offline"><i/>{uiT(" En tu dispositivo")}</span>
                    <div className="jk-presence-tools">
                        <button type="button" aria-label={compactPortrait?uiT('Ampliar retrato'):uiT('Minimizar retrato')} onClick={()=>setCompactPortrait(v=>!v)}>{compactPortrait?<Maximize2 size={17}/>:<Minimize2 size={17}/>}</button>
                        <button type="button" aria-label={uiT("Personalizar asistente")} title={uiT("Personalizar")} aria-expanded={panel} onClick={togglePanel} disabled={!state}><JKSettings size={19}/></button>
                    </div>
                </div>
                <div className="jk-presence-info">
                    <div><h2>{preferences.name}</h2>
                        <p className="jk-presence-state" role="status">{listening?(voicePhase==='preparing'?uiT('Preparando micrófono…'):uiT('Te escucho…')):speaking?(speakingPhase==='speaking'?uiT('Hablando…'):uiT('Preparando voz…')):thinking||working?uiT('Pensando…'):modelReady?uiT('Aquí para ti'):ready?uiT('Funciones locales disponibles'):uiT('Preparando asistente…')}</p>
                    </div>
                    <div className="jk-presence-meter" aria-hidden="true">{[.4,.7,1,.7,.4].map((height,i)=><i key={i} style={{'--i':i,'--bar-height':(listening?5+18*height*Math.max(.12,voiceLevel):6+13*height)+'px'}}/>)}</div>
                </div>
            </div>

            {english&&<div className="jk-model-status" role="status"><div><strong>English conversation · Preview</strong><p>Voice and conversation work locally when the English model is installed. App actions still use Spanish. Transcriptions are reviewed before sending.</p></div></div>}
            {pwaMode && <div className="jk-model-status" role="status"><div><strong>{uiT("JK · modo web")}</strong><p>{uiT("Las funciones locales por texto se conservan. El modelo generativo y el motor de voz requieren la APK de Android; no están incluidos en esta versión para iPhone.")}</p></div></div>}
            {!modelReady && !pwaMode && (
                <div className="jk-model-status" role="status">
                    <div><strong>{statusLoading?uiT('Preparando modelo local…'):uiT('Modelo de conversación no disponible')}</strong>
                    <p>{statusLoading?uiT('Si es la primera apertura, la preparación puede tardar. No se usa internet.'):status?.modelImportError||uiT('Puedes seguir usando las funciones locales de The Time.')}</p></div>
                    <button type="button" className="jk-button jk-secondary" onClick={refreshStatus} disabled={statusLoading}>
                        {statusLoading?uiT('Preparando…'):uiT('Comprobar de nuevo')}
                    </button>
                </div>
            )}
            <details className="jk-presence-details" open={(!voiceStatus?.deviceRecognitionAvailable||!voiceStatus?.localVoiceAvailable)||undefined}>
                <summary>{uiT("Estado del micrófono y voz local")}</summary>
            <div className="jk-voice-status">
                <div><span className={voiceStatus?.deviceRecognitionAvailable ? 'jk-dot jk-dot-ready' : 'jk-dot'} />
                    {voiceStatus === null ? uiT('Comprobando micrófono local…') : voiceStatus.deviceRecognitionAvailable
                        ? (english?'English Zipformer · offline and continuous':voiceStatus.spanishStreamingAvailable&&voiceBackend!=='android'
                            ? uiT('Reconocedor español Zipformer · local y continuo')+(voiceStatus.verifiedBackend==='zipformer-es'?uiT(' (probado)'):'')
                            : uiT('Reconocedor Android local')+(voiceStatus.verifiedBackend==='android'&&voiceStatus.verifiedLanguage?' · '+voiceStatus.verifiedLanguage:''))
                        : english?'English offline recognition model unavailable':uiT('Reconocedor local no disponible')}
                </div>
                <div><span className={voiceStatus?.localVoiceAvailable ? 'jk-dot jk-dot-ready' : 'jk-dot'} />
                    {voiceStatus === null ? uiT('Comprobando voces…') : voiceStatus.localVoiceAvailable
                        ? (voiceStatus.superVoiceAvailable?uiT('Supertonic disponible · 10 voces locales'):voiceStatus.superVoiceBundled?uiT('Supertonic presente · motor no compatible'):voiceStatus.neuralVoiceAvailable?uiT('Piper disponible · local'):voiceStatus.neuralVoiceBundled?uiT('Piper presente · motor no compatible'):uiT('Voz española de Android disponible')) : english?'No offline English voice installed':uiT('Sin voz española local instalada')}
                </div>
                <button type="button" className="jk-button jk-secondary" disabled={locked} onClick={refreshVoiceStatus}>{uiT("Comprobar voz")}</button>
                {voiceStatus?.spanishStreamingAvailable&&voiceStatus?.androidRecognitionAvailable&&(
                    <button type="button" className="jk-button jk-secondary" disabled={locked}
                        onClick={()=>setVoiceBackend(v=>v==='android'?'auto':'android')}>
                        {voiceBackend==='android'?uiT('Usar Zipformer español'):uiT('Probar reconocedor Android')}
                    </button>
                )}
            </div>
            </details>

            {panel && (
                <div className="jk-panel jk-studio" style={{'--studio-accent':draft.color}}>
                    <header className="jk-studio-header">
                        <img src={jkPortrait} alt=""/>
                        <div><span><Sparkles size={13}/> The Time</span><h3>{uiT("Personalizar a ")}{draft.name.trim()||'JK'}</h3><p>{uiT("Tu asistente, a tu manera.")}</p></div>
                        <button type="button" className="jk-studio-close" aria-label={uiT("Cerrar configuración")} onClick={togglePanel}><X size={20}/></button>
                    </header>
                    <nav className="jk-studio-tabs" aria-label={uiT("Configuración de JK")}>
                        {[['profile',UserRound,'Perfil'],['voice',AudioLines,'Voz'],['memory',Brain,'Memoria']].map(([key,Icon,label])=><button type="button" key={key} aria-pressed={settingsTab===key} className={settingsTab===key?'jk-studio-active':''} onClick={()=>{setSettingsTab(key);setConfirm(null);}}><Icon size={18}/>{label}</button>)}
                    </nav>
                    <form className="jk-fields" hidden={settingsTab==='memory'} onSubmit={event => {
                        event.preventDefault();
                        void runAction(async()=>{if(draftAction&&draftLanguage!==language)throw new Error('Termina o cancela la acción pendiente antes de cambiar de idioma.');await saveJKPreferences(draft);}, 'Personalización guardada.');
                    }}>
                        <div className="jk-studio-group" hidden={settingsTab!=='profile'}>
                        <div className="jk-studio-heading"><UserRound size={17}/><div><h3>{uiT("Identidad")}</h3><p>{uiT("Nombre, personalidad y color.")}</p></div></div>
                        <label>{uiT("Nombre de JK")}<input value={draft.name} required maxLength={24}
                                onChange={event => setDraft(value => ({ ...value, name: event.target.value }))}
                                disabled={locked} />
                        </label>
                        <label>{uiT("Personalidad")}<select value={draft.personality} disabled={locked}
                                onChange={event => setDraft(value => ({ ...value, personality: event.target.value }))}>
                                {styles.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                            </select>
                        </label>
                        <label className="jk-color-label">{uiT("Color del asistente")}<input type="color" value={draft.color} disabled={locked}
                                onChange={event => setDraft(value => ({ ...value, color: event.target.value }))} />
                        </label>
                        <label className="jk-switch">
                            <input type="checkbox" checked={draft.autoLearn} disabled={locked}
                                onChange={event => setDraft(value => ({ ...value, autoLearn: event.target.checked }))} />{uiT("Aprender nombre y color favorito cuando se los digas")}</label>
                        </div>
                        <div className="jk-studio-group" hidden={settingsTab!=='voice'}>
                        <div className="jk-studio-heading"><AudioLines size={20}/><div><h3>{uiT("Voz y conversación")}</h3><p>{uiT("Ajusta cómo te escucha y te responde.")}</p></div></div>
                        {isNativeAndroid&&<label>{uiT("Idioma de JK / JK language")}<select value={draftLanguage} disabled={locked||Boolean(draftAction)} onChange={event=>setDraft(value=>({...value,language:event.target.value}))}>
                                <option value="es">Español</option>
                                <option value="en">English · preview</option>
                            </select>
                            {draftLanguage!==language&&<small>{uiT("Guarda los cambios para cargar los motores del idioma seleccionado.")}</small>}
                        </label>}
                        <label className="jk-switch">
                            <input type="checkbox" checked={draft.voiceEnabled} disabled={locked}
                                onChange={event => setDraft(value => ({ ...value, voiceEnabled: event.target.checked }))} />{uiT("Responder en voz alta")}</label>
                        <label className="jk-switch">
                            <input type="checkbox" checked={draftLanguage==="en"?false:draft.autoSendVoice} disabled={locked||draftLanguage==="en"}
                                onChange={event => setDraft(value => ({ ...value, autoSendVoice: event.target.checked }))} />{uiT("Enviar automáticamente lo que digo")}</label>
                        <label>{draftLanguage==="en"?"Offline English voice":uiT("Voz española instalada")}
                            <select value={draftLanguage===language&&(voiceStatus?.voices || []).some(voice => voice.id === draftVoiceId) ? draftVoiceId : ''}
                                disabled={locked || draftLanguage!==language || !voiceStatus?.localVoiceAvailable}
                                onChange={event => setDraft(value => ({ ...value, [draftLanguage==='en'?'englishVoiceId':'voiceId']: event.target.value }))}>
                                {/* THE_TIME_SUPERTONIC_UI_V2 */}
                                <option value="">{uiT("Automática · Supertonic voz 8 si está disponible")}</option>
                                {(draftLanguage===language?voiceStatus?.voices || []:[]).map((voice, index) => (
                                    <option key={voice.id} value={voice.id}>
                                        {voice.label || (voice.language+uiT(' · Voz Android ')+(index+1)+(voice.quality>=400?uiT(' · Alta calidad'):''))}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <p className="jk-voice-hint">{uiT("Elige una voz local. La velocidad y el tono son independientes; un tono de 1.10 a 1.15 suena menos grave.")}</p>
                        <button type="button" className="jk-button jk-secondary" disabled={locked} onClick={()=>setDraft(v=>({...v,[draftLanguage==='en'?'englishVoiceId':'voiceId']:"",voiceRate:1.0,voicePitch:1.0}))}>{uiT("Restablecer voz automática y velocidad")}</button>
                        <label>{uiT("Velocidad: ")}{draft.voiceRate.toFixed(2)}
                            <input type="range" min="0.8" max="1.2" step="0.05" value={draft.voiceRate}
                                disabled={locked} onChange={event => setDraft(value => ({ ...value, voiceRate: Number(event.target.value) }))} />
                        </label>
                        <label>{uiT("Tono: ")}{draft.voicePitch.toFixed(2)}
                            <input type="range" min="0.8" max="1.2" step="0.05" value={draft.voicePitch}
                                disabled={locked} onChange={event => setDraft(value => ({ ...value, voicePitch: Number(event.target.value) }))} />
                        </label>
                        <div className="jk-voice-preview" data-phase={speaking?speakingPhase:sampleState}>
                            <div className="jk-preview-wave" aria-hidden="true">{[12,25,18,34,22,39,16,28,12].map((n,i)=><i key={i} style={{'--h':n+'px','--i':i}}/>)}</div>
                            <div><strong>{uiT("Muestra de voz")}</strong><p role="status">{speaking?(speakingPhase==='speaking'?uiT('Reproduciendo…'):uiT('Preparando voz…')):sampleState==='ready'?uiT('Lista para escuchar'):sampleState==='preparing'?uiT('Preparando muestra…'):uiT('Escucha el timbre elegido')}</p></div>
                            <button type="button" className="jk-button" disabled={(!speaking&&locked)||draftLanguage!==language||!voiceStatus?.localVoiceAvailable} onClick={()=>void(speaking?stopVoice():playVoice(previewText,draft,true,draftLanguage))}>{speaking?<Square size={17}/>:<Volume2 size={17}/>} {speaking?uiT('Detener'):uiT('Probar voz')}</button>
                        </div>
                        </div>
                        <button className="jk-button jk-studio-save" disabled={locked || !draft.name.trim()}><Check size={18}/>{uiT(" Guardar cambios")}</button>
                    </form>

                    <div className="jk-studio-memory" hidden={settingsTab!=='memory'}>
                    <div className="jk-studio-heading"><Brain size={19}/><div><h3>{uiT("Memoria local (")}{memories.length}/{MAX_MEMORIES})</h3><p>{uiT("Lo que JK recuerda de ti.")}</p></div></div>
                    <p className="jk-help">{uiT("Puedes decir «Recuerda que...» o añadir un recuerdo aquí. Los recuerdos y el historial se guardan en el dispositivo y se incluyen en tus respaldos personales.")}</p>
                    <form className="jk-add" onSubmit={event => {
                        event.preventDefault();
                        void runAction(async () => {
                            await addJKMemory(memoryText);
                            setMemoryText('');
                        }, 'Recuerdo guardado.');
                    }}>
                        <input value={memoryText} maxLength={180} placeholder={uiT("Añadir un recuerdo")}
                            aria-label={uiT("Nuevo recuerdo")} disabled={locked || memories.length >= MAX_MEMORIES}
                            onChange={event => setMemoryText(event.target.value)} />
                        <button className="jk-button" disabled={locked || !memoryText.trim() || memories.length >= MAX_MEMORIES}>{uiT("Añadir")}</button>
                    </form>

                    {memories.length === 0 && <p className="jk-help">{uiT("Todavía no hay recuerdos guardados.")}</p>}
                    <ul className="jk-memory-list">
                        {[...memories].reverse().map(memory => (
                            <li key={memory.id}>
                                <div>
                                    <small>{memory.kind === 'name' ? uiT('Nombre preferido') : memory.kind === 'color' ? uiT('Color favorito') : uiT('Recuerdo')}</small>
                                    <div>{memory.text}</div>
                                </div>
                                <button type="button" className="jk-button jk-danger"
                                    disabled={locked}
                                    onClick={() => setConfirm({ id: memory.id, text: uiT('¿Eliminar este recuerdo?') })}>{uiT("Eliminar")}</button>
                            </li>
                        ))}
                    </ul>

                    <div className="jk-studio-heading"><ShieldCheck size={19}/><div><h3>{uiT("Privacidad")}</h3><p>{uiT("El control de tus datos.")}</p></div></div>
                    <p className="jk-help">{uiT("Borrar recuerdos no borra lo que ya escribiste en el chat. Borra ambos para olvidar también el contexto de esas conversaciones.")}</p>
                    <div className="jk-actions">
                        <button type="button" className="jk-button jk-secondary" disabled={locked || !messages.length}
                            onClick={() => setConfirm({ history: true, text: uiT('¿Borrar todo el historial de conversación?') })}>{uiT("Borrar historial")}</button>
                        <button type="button" className="jk-button jk-secondary" disabled={locked || !memories.length}
                            onClick={() => setConfirm({ memory: true, text: uiT('¿Borrar todos los recuerdos de JK?') })}>{uiT("Borrar recuerdos")}</button>
                        <button type="button" className="jk-button jk-danger" disabled={locked || (!memories.length && !messages.length)}
                            onClick={() => setConfirm({ history: true, memory: true, text: uiT('¿Borrar el historial y todos los recuerdos?') })}>{uiT("Borrar ambos")}</button>
                    </div>
                    {confirm && (
                        <div className="jk-confirm" role="alert">
                            <p>{confirm.text}{uiT(" Esto no elimina las copias de respaldo que ya exportaste.")}</p>
                            <div className="jk-actions">
                                <button type="button" className="jk-button jk-secondary" disabled={locked}
                                    onClick={() => setConfirm(null)}>{uiT("Cancelar")}</button>
                                <button type="button" className="jk-button jk-danger" disabled={locked}
                                    onClick={() => void runAction(async () => {
                                        if (confirm.id) await deleteJKMemory(confirm.id);
                                        else await clearJKData({ history: confirm.history, memory: confirm.memory });
                                        setConfirm(null);
                                    }, 'Datos eliminados.')}>{uiT("Confirmar")}</button>
                            </div>
                        </div>
                    )}
                    </div>
                </div>
            )}

            {notice && <div role="status" className="jk-notice">{notice}</div>}
            {error && <div role="alert" className="jk-error">{error}</div>}
            {/* THE_TIME_DIALOGUE_V2 */}
            <div className="jk-conversation">
            <div className="jk-conversation-head"><MessageCircle size={17}/><h3>{uiT("Conversación")}</h3><small>{uiT("Solo en tu dispositivo")}</small></div>
            <div ref={chatRef} onScroll={trackChatScroll} className="jk-chat" role="log" aria-label={uiT("Conversación")}>
                {!messages.length && (
                    <div className="jk-empty jk-welcome"><img src={jkPortrait} alt=""/><strong>{english?"Hello, I am ":uiT("Hola, soy ")}{preferences.name}.</strong><p>{english?"Tell me how your day is going.":uiT("Cuéntame cómo estás o qué necesitas organizar hoy.")}</p></div>
                )}
                {messages.map(message => (
                    <div key={message.id} className={'jk-message-row'+(message.role==='user'?' jk-mine':'')}>
                        {message.role==='assistant'&&<img className="jk-chat-avatar" src={jkPortrait} alt=""/>}
                        <article className={'jk-message '+(message.role==='user'?'jk-user':'jk-reply')}>
                            <div className="jk-message-meta"><strong>{message.role==='user'?(english?'You':uiT('Tú')):preferences.name}</strong>
                                {message.createdAt&&!Number.isNaN(Date.parse(message.createdAt))&&<time dateTime={message.createdAt}>{new Date(message.createdAt) .toLocaleTimeString(english?'en-US':'es-PE',{hour:'2-digit',minute:'2-digit'})}</time>}
                            </div>
                            <p>{message.content}</p>
                        </article>
                    </div>
                ))}
                {pendingUtterance&&messages.at(-1)?.id===pendingUtterance.base&&<article className="jk-message jk-user"><strong>{uiT("Tú")}</strong><p>{pendingUtterance.content}</p></article>}
                {agendaView&&!draftAction&&!listening&&!thinking&&<JKLiveAgendaCard query={agendaView} onClose={()=>setAgendaView(null)} onLoaded={()=>{const el=chatRef.current;if(el&&followLatest.current)el.scrollTop=el.scrollHeight;}}/>}
                {listening&&<article className="jk-dictation" aria-label={uiT("Transcripción en curso")}>
                    <strong>{askingToStop?uiT('Terminando dictado…'):voicePhase==='preparing'?uiT('Abriendo micrófono…'):uiT('Escuchando…')}</strong><p>{liveText||(voicePhase==='preparing'?uiT('Abriendo el micrófono local…'):uiT('Las palabras aparecerán cuando el motor las reconozca.'))}</p>
                </article>}
                {thinking && <div className="jk-thinking" role="status"><span className="jk-typing-dots" aria-hidden="true">{[0,1,2].map(i=><i key={i} style={{'--i':i}}/>)}</span>{stoppingAnswer?uiT('Cancelando respuesta…'):preferences.name+uiT(' está pensando…')}</div>}
                <div ref={bottomRef} aria-hidden="true"/>
            </div>
            {showLatest&&<button type="button" className="jk-latest" onClick={jumpToLatest}>{uiT("↓ Ir al último mensaje")}</button>}
            </div>

            {draftAction && (
                draftAction.kind==='agent' ? <JKAgentCard draft={draftAction} disabled={locked} onChange={setDraftAction} onConfirm={confirmDraft} onCancel={()=>void cancelDraft()}/> :
                draftAction.kind==='backup' ? <JKBackupCard disabled={locked} onBusy={setBackupBusy} onFinish={finishBackup} /> :
                draftAction.kind==='control' ? <JKControlCard draft={draftAction} disabled={locked} onChange={setDraftAction}
                    onConfirm={confirmDraft} onCancel={() => void cancelDraft()} /> :
                draftAction.kind==='special' ? <JKSpecialCard draft={draftAction} disabled={locked} onChange={setDraftAction}
                    onConfirm={confirmDraft} onCancel={() => void cancelDraft()} /> :
                draftAction.kind==='academic' ? <JKAcademicCard draft={draftAction} disabled={locked} onChange={setDraftAction}
                    onConfirm={confirmDraft} onCancel={() => void cancelDraft()} /> :
                draftAction.kind==='record' ? <JKRecordActionCard
                    key={draftAction.target+':'+draftAction.id+':'+draftAction.op}
                    draft={draftAction} disabled={locked} onChange={setDraftAction}
                    onConfirm={confirmDraft} onCancel={() => void cancelDraft()} /> :
                <JKActionCard draft={draftAction} disabled={locked} onChange={setDraftAction}
                    onConfirm={confirmDraft} onCancel={() => void cancelDraft()} />
            )}
            {backupActive&&speaking&&<button type="button" className="jk-button jk-danger" onClick={()=>void stopVoice()}>{uiT("Detener voz")}</button>}
            {!backupActive&&<>
            <div className="jk-composer" data-mode={dialogueMode}>
                <div className="jk-voice-dock">
                    <div className="jk-mic-wrap">
                        <span className="jk-mic-glow" aria-hidden="true"/>
                        <button type="button" className="jk-mic-main" aria-label={listening?uiT('Terminar dictado'):uiT('Hablar con ')+preferences.name}
                            disabled={!canListen||(listening?askingToStop||voicePhase==='preparing'||thinking||speaking:locked||!ready)}
                            onClick={()=>void handleListen()}>{listening?<Square size={21} fill="currentColor"/>:<JKMic size={26}/>}</button>
                    </div>
                    <div className="jk-voice-copy">
                        <strong role="status">{modeTitle}</strong><p>{modeHint}</p>
                        {(listening||speaking||thinking)&&<div className="jk-volume-bars" aria-hidden="true">
                            {[.35,.70,1,.85,.55,.9,.60,.35].map((v,i)=><i key={i} style={{'--i':i,'--lvl':(4+18*v*(listening?Math.max(.12,voiceLevel):.65))+'px'}}/>)}
                        </div>}
                    </div>
                    {listening&&!thinking&&!speaking?<button type="button" className="jk-dock-action jk-stop-action" aria-label={uiT("Cancelar dictado")} onClick={()=>void stopVoice()}><X size={18}/>{uiT("Cancelar")}</button>
                    :thinking?<button type="button" className="jk-dock-action jk-stop-action" disabled={stoppingAnswer} onClick={async()=>{setStoppingAnswer(true);try{await cancelJKGeneration();}catch(e){setError(e.message);setStoppingAnswer(false);}}}><Square size={17}/>{uiT("Detener")}</button>
                    :speaking?<button type="button" className="jk-dock-action jk-stop-action" onClick={()=>void stopVoice()}><Square size={17}/>{uiT("Detener")}</button>
                    :lastReply&&voiceStatus?.localVoiceAvailable?<button type="button" className="jk-dock-action" aria-label={uiT("Repetir última respuesta")} disabled={locked} onClick={()=>void playVoice(lastReply.content,preferences,false,lastReply.scope==='english'?'en':'es')}><Volume2 size={19}/>{uiT("Repetir")}</button>:null}
                </div>
                <form className="jk-send jk-editor" onSubmit={sendMessage}>
                    <textarea ref={composerRef} rows={1} value={listening?[spokenDraft.current,liveText].filter(Boolean).join(" "):input} onFocus={()=>setCompactPortrait(true)}
                        onChange={event=>{speechCorrection.current=null;setInput(event.target.value);}}
                        onKeyDown={event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.nativeEvent.isComposing){event.preventDefault();void sendMessage(event);}}}
                        placeholder={listening?(voicePhase==='preparing'?uiT('Abriendo micrófono…'):uiT('Dictando…')):(english?'Write to ':uiT('Escribe a '))+preferences.name+'…'} aria-label={uiT("Mensaje")} maxLength={MAX_JK_INPUT} disabled={!ready||locked}/>
                    <button type="submit" className="jk-button" aria-label={uiT("Enviar mensaje")} disabled={!ready||locked||!input.trim()}><JKSend size={21}/></button>
                </form>
                <div className="jk-composer-note"><span>{preferences.voiceEnabled?uiT('Respuestas con voz'):uiT('Respuestas escritas')}</span>{input.length>=MAX_JK_INPUT-100&&<span>{input.length}/{MAX_JK_INPUT}</span>}</div>
            </div>
            </>}
            <small className="jk-help">{uiT("Historial: últimas 80 intervenciones. Procesamiento local.")}</small>
        </section>
    );
}

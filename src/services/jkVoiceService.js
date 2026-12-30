import { Capacitor, registerPlugin } from '@capacitor/core';

const voice = registerPlugin('JKVoice');
const native = () => Capacitor.getPlatform() === 'android';

export async function getJKVoiceStatus() {
    if (!native()) return {
        androidApi: 0,
        deviceRecognitionAvailable: false,
        ttsReady: false,
        localVoiceAvailable: false,
        voices: [],
    };
    return voice.getStatus();
}

export async function listenJKOffline(onPartial,onLevel,onState,backend="auto") {
    if (!native()) throw new Error('El reconocimiento local está disponible en Android.');
    let active=true,listener,levelListener,stateListener;
    try {
        const registrations=await Promise.allSettled([
            typeof onPartial==='function'?voice.addListener('voicePartial',event=>{if(active&&typeof event?.text==='string')onPartial(event.text.slice(0,1500));}):null,
            typeof onLevel==='function'?voice.addListener('voiceLevel',event=>{if(active&&Number.isFinite(event?.level))onLevel(Math.max(0,Math.min(1,event.level)));}):null,
            typeof onState==='function'?voice.addListener('voiceState',event=>{if(active&&typeof event?.state==='string')onState(event.state);}):null,
        ]);
        [listener,levelListener,stateListener]=registrations.map(item=>item.status==='fulfilled'?item.value:null);
        const failed=registrations.find(item=>item.status==='rejected');
        if(failed)throw failed.reason;
        return await voice.listen({backend});
    } finally {
        active=false;
        if(listener)await listener.remove().catch(()=>{});
        if(levelListener)await levelListener.remove().catch(()=>{});
        if(stateListener)await stateListener.remove().catch(()=>{});
    }
}

export async function stopJKListening() {
    if (native()) await voice.stopListening();
}

export function cleanJKSpokenText(text){
    return String(text??'')
        .replace(/\[([^\]]+)\]\([^)]*\)/g,'$1')
        .replace(/https?:\/\/[^\s]+/g,' enlace ')
        .replace(/^\s{0,3}#{1,6}\s+/gm,'')
        .replace(/\*{1,3}([^*\n]+)\*{1,3}/g,'$1')
        .replace(/(\d)\s*\*\s*(?=\d)/g,'$1 por ')
        .replace(/\*+|_{2,}|~{2,}|`+/g,'')
        .replace(/^\s*[-*•]\s+/gm,'')
        .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u200D\u20E3]/gu,'')
        // THE_TIME_NATURAL_V4: preserve paragraph/list boundaries as spoken punctuation.
        .replace(/[ \t]*\r?\n+[ \t]*/g,'\n')
        .replace(/([^\s.!?;:,…])\n+(?=\S)/g,'$1. ')
        .replace(/\s+/g,' ').trim();
}
// THE_TIME_SPEECH_PHASE_V2
export async function speakJKOffline(text, preferences, onState, preview=false) {
    if (!native()) throw new Error('La voz local está disponible en Android.');
    const spoken=cleanJKSpokenText(text).slice(0,2000);
    if(!spoken.trim())return {cancelled:false,skipped:true};
    let listener;
    try {
    if(typeof onState==="function")listener=await voice.addListener("voiceState",event=>{if(typeof event?.state==="string")onState(event.state);});
    return await voice.speak({
        text: spoken,
        voiceId: preferences.voiceId ?? '',
        rate: preferences.voiceRate ?? 0.95,
        pitch: preferences.voicePitch ?? 1,
        preview: preview?"yes":"no",
    });
    } finally {if(listener)await listener.remove().catch(()=>{});}
}

export async function cancelJKVoice() {
    if (native()) await voice.cancel();
}

export async function releaseJKRecognition(){ if(native())await voice.releaseRecognition(); }

// THE_TIME_RESPUESTA_V5
export async function prepareJKVoice(text, preferences) {
    if (!native()) return {ready:false};
    return voice.prepareVoice({text:cleanJKSpokenText(text).slice(0,180),voiceId:preferences.voiceId??'',rate:preferences.voiceRate??.95});
}
export async function cancelJKPreparation() { if(native())await voice.cancelPreparation(); }

package com.kalheb.thetime;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@CapacitorPlugin(name = "JKVoice", permissions = {
    @Permission(alias = "microphone", strings = {Manifest.permission.RECORD_AUDIO})
})
public class JKVoicePlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private TextToSpeech tts;
    private boolean ttsInitialized;
    private boolean initPending;
    private int initGeneration;
    private boolean destroyed;
    private boolean paused;
    private final List<PluginCall> statusCalls = new ArrayList<>();
    private SpeechRecognizer recognizer;
    private JKSpanishStreaming streaming;
    private String activeBackend = "android";
    private PluginCall listenCall;
    private boolean recognitionStarted;
    private String recognitionLanguage = "es-PE";
    private String verifiedLanguage = null;
    private final StringBuilder transcript = new StringBuilder();
    private String currentPartial = "";
    private JSArray lastAlternatives;
    private int segmentCount, consecutiveErrors;
    private boolean stopRequested, reviewRequired;
    private long lastLevelAt;
    private static final int MAX_DICTATION = 1500;
    private static final long MAX_LISTEN_MS = 300000;

    // THE_TIME_PIPER_V1
    private JKNeuralVoice.Job neuralJob;
    // THE_TIME_RESPUESTA_V5: silent preparation, separate from actual playback.
    private JKNeuralVoice.Job previewJob;
    private String previewKey;
    private void cancelPreview(){
        if(previewJob!=null)previewJob.cancel();
        previewJob=null;previewKey=null;previewToken=null;
    }
    private String previewKey(String text,String id,float speed,String language){return language+"|"+id+"|"+speed+"|"+text;}
    @PluginMethod public void cancelPreparation(PluginCall call){
        main.post(()->{cancelPreview();call.resolve();});
    }
    @PluginMethod public void prepareVoice(PluginCall call){
        main.post(()->{
            if(destroyed||paused||listenCall!=null||speakCall!=null||streaming!=null){
                JSObject result=new JSObject();result.put("ready",false);call.resolve(result);return;
            }
            try{
                String text=call.getString("text","").trim();
                final String language=JKSpanishStreaming.language(call.getString("language","es"));
                String selected=call.getString("voiceId","");
                if("en".equals(language)&&!JKNeuralVoice.isSuper(selected))selected="";
                String id=selected;
                if(selected.isEmpty())id=JKNeuralVoice.superAvailable(getContext())?JKNeuralVoice.superId(8):("en".equals(language)?"":JKNeuralVoice.ID);
                boolean installed=JKNeuralVoice.isSuper(id)?JKNeuralVoice.superAvailable(getContext()):"es".equals(language)&&JKNeuralVoice.ID.equals(id)&&JKNeuralVoice.available(getContext());
                if(text.isEmpty()||text.length()>180||!installed){
                    JSObject result=new JSObject();result.put("ready",false);call.resolve(result);return;
                }
                float speed=Math.max(.8f,Math.min(1.2f,call.getDouble("rate",.95).floatValue()));
                String key=previewKey(text,id,speed,language);
                cancelPreview();
                previewKey=key;
                // Identity token prevents an old cancelled task from clearing a newer one.
                final Object token=new Object();
                previewToken=token;
                previewJob=JKNeuralVoice.prepare(getContext(),text,speed,id,language,new JKNeuralVoice.Listener(){
                    public void started(){}
                    public void finished(boolean cancelled,String error){
                        main.post(()->{
                            if(previewToken==token){previewJob=null;previewKey=null;previewToken=null;}
                            JSObject result=new JSObject();result.put("ready",!cancelled&&error==null);call.resolve(result);
                        });
                    }
                });
            }catch(Exception e){cancelPreview();JSObject result=new JSObject();result.put("ready",false);call.resolve(result);}
        });
    }
    private Object previewToken;
    private PluginCall speakCall;
    private String utteranceId;

    private boolean hasOnDeviceRecognizer() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            && SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
    }

    private int localeRank(Locale locale) {
        String region = locale.getCountry().toUpperCase(Locale.ROOT);
        switch (region) {
            case "PE": return 0;
            case "MX": return 1;
            case "US": return 2;
            case "ES": return 3;
            default: return 4;
        }
    }

    private List<Voice> localVoices(String language) {
        List<Voice> result = new ArrayList<>();
        if (!ttsInitialized || tts == null) return result;
        Set<Voice> all = tts.getVoices();
        if (all != null) {
            for (Voice voice : all) {
                if (voice == null || voice.getLocale() == null) continue;
                if (!language.equals(voice.getLocale().getLanguage())) continue;
                if (voice.isNetworkConnectionRequired()) continue;
                Set<String> features = voice.getFeatures();
                if (features != null && features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                result.add(voice);
            }
        }
        result.sort(Comparator.comparingInt(Voice::getQuality).reversed()
            .thenComparingInt(v -> localeRank(v.getLocale()))
            .thenComparing(Voice::getName));
        return result;
    }

    private void resolveStatus(PluginCall call) {
        try {
            final String language=JKSpanishStreaming.language(call.getString("language","es"));
            List<Voice> voices = localVoices(language);
            JSArray items = new JSArray();
            // THE_TIME_SUPERTONIC_V2
            boolean neural="es".equals(language)&&JKNeuralVoice.available(getContext());
            boolean superVoice=JKNeuralVoice.superAvailable(getContext());
            if(superVoice){
                for(int sid=5;sid<10;sid++){
                    JSObject item=new JSObject();
                    item.put("id",JKNeuralVoice.superId(sid));
                    item.put("language",language);
                    item.put("label","Supertonic · voz "+sid+" (M"+(sid-4)+")");
                    item.put("engine","supertonic");
                    items.put(item);
                }
                for(int sid=0;sid<5;sid++){
                    JSObject item=new JSObject();
                    item.put("id",JKNeuralVoice.superId(sid));
                    item.put("language",language);
                    item.put("label","Supertonic · voz "+sid+" (F"+(sid+1)+")");
                    item.put("engine","supertonic");
                    items.put(item);
                }
            }
            if(neural){
                JSObject item=new JSObject();
                item.put("id",JKNeuralVoice.ID);
                item.put("language","es-MX");
                item.put("label","Piper · español latino (Ald)");
                item.put("engine","neural");
                items.put(item);
            }
            for (Voice voice : voices) {
                JSObject item = new JSObject();
                item.put("id", voice.getName());
                item.put("language", voice.getLocale().toLanguageTag());
                item.put("quality", voice.getQuality());
                items.put(item);
            }
            JSObject result = new JSObject();
            result.put("androidApi", Build.VERSION.SDK_INT);
            boolean bundled=JKSpanishStreaming.assetsAvailable(getContext(),language);
            if(bundled&&!paused&&!destroyed)JKSpanishStreaming.warmUp(getContext(),language);
            // English is always bundled ASR, never Android's Spanish recognizer nor network.
            boolean androidRecognition="es".equals(language)&&hasOnDeviceRecognizer();
            result.put("deviceRecognitionAvailable", bundled || androidRecognition);
            result.put("spanishStreamingAvailable", "es".equals(language)&&bundled);
            result.put("englishStreamingAvailable", "en".equals(language)&&bundled);
            result.put("language",language);
            result.put("androidRecognitionAvailable", androidRecognition);
            result.put("ttsReady", ttsInitialized);
            result.put("neuralVoiceAvailable",neural);
            result.put("neuralVoiceBundled","es".equals(language)&&JKNeuralVoice.bundled(getContext()));
            result.put("superVoiceAvailable",superVoice);
            result.put("superVoiceBundled",JKNeuralVoice.superBundled(getContext()));
            result.put("localVoiceAvailable", superVoice||neural||!voices.isEmpty());
            result.put("voices", items);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("No se pudo consultar la voz local.", e);
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        main.post(() -> {
            if (destroyed) {
                call.reject("El servicio de voz se cerró.");
                return;
            }
            if (ttsInitialized) {
                resolveStatus(call);
                return;
            }
            statusCalls.add(call);
            if (initPending) return;
            initPending = true;
            final int generation = ++initGeneration;
            try {
                tts = new TextToSpeech(getContext().getApplicationContext(), status ->
                    main.post(() -> finishTtsInit(generation, status == TextToSpeech.SUCCESS)));
            } catch (Exception e) {
                finishTtsInit(generation, false);
                return;
            }
            main.postDelayed(() -> finishTtsInit(generation, false), 9000);
        });
    }

    private void finishTtsInit(int generation, boolean success) {
        if (destroyed || !initPending || generation != initGeneration) return;
        initPending = false;
        ttsInitialized = success && tts != null;
        if (ttsInitialized) {
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) {
                    main.post(() -> {
                        if (id.equals(utteranceId)) emitVoiceState("speaking");
                    });
                }
                @Override public void onDone(String id) {
                    main.post(() -> finishSpeech(id, false, null));
                }
                @Override public void onError(String id) {
                    main.post(() -> finishSpeech(id, false, "No se pudo sintetizar la voz local."));
                }
                @Override public void onError(String id, int errorCode) {
                    main.post(() -> finishSpeech(id, false, "Error de voz local: " + errorCode));
                }
                @Override public void onStop(String id, boolean interrupted) {
                    main.post(() -> finishSpeech(id, true, null));
                }
            });
        } else if (tts != null) {
            tts.shutdown();
            tts = null;
        }
        List<PluginCall> calls = new ArrayList<>(statusCalls);
        statusCalls.clear();
        for (PluginCall call : calls) resolveStatus(call);
    }

    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphonePermissionResult");
        } else {
            main.post(() -> beginListening(call));
        }
    }

    @PermissionCallback
    private void microphonePermissionResult(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            main.post(() -> beginListening(call));
        } else {
            call.reject("Permite el micrófono para hablar con JK.");
        }
    }

    private Intent recognitionIntent(String tag) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, tag);
        intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        // El proveedor puede ignorar estos tiempos. La sesión lógica sobrevive
        // a sus finales de segmento, sin enviar nada al chat hasta Terminar.
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);

        return intent;
    }

    private void beginListening(PluginCall call) {
        if (destroyed || paused) {
            call.reject("Abre el asistente e intenta hablar de nuevo.");
            return;
        }
        if (listenCall != null || speakCall != null || streaming != null) {
            call.reject("Espera a que termine la voz actual.");
            return;
        }
        cancelPreview();
        final String language=JKSpanishStreaming.language(call.getString("language","es"));
        final boolean english="en".equals(language);
        final boolean useStreaming=(english||!"android".equals(call.getString("backend", ""))) && JKSpanishStreaming.assetsAvailable(getContext(),language);
        if(english&&!useStreaming){
            call.reject("The offline English recognition model is not bundled.");
            return;
        }
        if (!useStreaming && !hasOnDeviceRecognizer()) {
            call.reject("Este dispositivo no ofrece reconocimiento de voz local mediante Android. No se usará la nube.");
            return;
        }
        listenCall = call;
        transcript.setLength(0);
        currentPartial = "";
        lastAlternatives = null;
        segmentCount = 0;
        consecutiveErrors = 0;
        stopRequested = false;
        reviewRequired = false;
        recognitionLanguage = verifiedLanguage != null ? verifiedLanguage : "es-PE";
        activeBackend=useStreaming?JKSpanishStreaming.backend(language):"android";
        if(useStreaming){
            recognitionLanguage=language;
            startStreaming(call,language);
            return;
        }
        final PluginCall logicalCall = call;
        main.postDelayed(() -> {
            if (listenCall == logicalCall) {
                reviewRequired = true;
                requestStop();
            }
        }, MAX_LISTEN_MS);
        startSegment(verifiedLanguage == null);
    }

    private void startStreaming(PluginCall call,String language) {
        emitVoiceState("preparing");
        final JKSpanishStreaming session=new JKSpanishStreaming(getContext(), language, new JKSpanishStreaming.Listener(){
            public void onReady(){ main.post(()->{if(listenCall==call)emitVoiceState("listening");}); }
            public void onPartial(String text){ main.post(()->{if(listenCall==call)emitPartial(text);}); }
            public void onLevel(double level){ main.post(()->{if(listenCall==call){JSObject value=new JSObject();value.put("level",level);notifyListeners("voiceLevel",value);}}); }
            public void onFinished(String text, boolean cancelled, boolean review, String error){
                main.post(()->{
                    streaming=null;
                    if(listenCall!=call)return;
                    reviewRequired=review;
                    finishListening(text,cancelled,error);
                });
            }
        });
        streaming=session;
        session.start();
    }

    private String combined(String tail) {
        String prefix = transcript.toString().trim();
        String part = tail == null ? "" : tail.trim();
        return prefix.isEmpty() ? part : part.isEmpty() ? prefix : prefix + " " + part;
    }

    private void emitPartial(String text) {
        JSObject payload = new JSObject();
        payload.put("text", text.substring(0, Math.min(MAX_DICTATION, text.length())));
        notifyListeners("voicePartial", payload);
    }

    private void closeSegment() {
        SpeechRecognizer old = recognizer;
        recognizer = null;
        recognitionStarted = false;
        if (old != null) {
            try { old.cancel(); } catch (Exception ignored) {}
            try { old.destroy(); } catch (Exception ignored) {}
        }
    }

    private void appendSegment(String text) {
        if (text == null || text.trim().isEmpty()) return;
        String next = combined(text);
        if (next.length() > MAX_DICTATION) {
            next = next.substring(0, MAX_DICTATION);
            reviewRequired = true;
        }
        transcript.setLength(0);
        transcript.append(next);
        segmentCount++;
        currentPartial = "";
        emitPartial(transcript.toString());
    }

    private void restartSegment(long delayMs) {
        closeSegment();
        currentPartial = "";
        final PluginCall logical = listenCall;
        if (logical == null) return;
        if (stopRequested || transcript.length() >= MAX_DICTATION) {
            if (transcript.length() >= MAX_DICTATION) reviewRequired = true;
            finishDictation();
            return;
        }
        emitVoiceState("listening");
        main.postDelayed(() -> {
            if (listenCall == logical && recognizer == null && !stopRequested && !paused && !destroyed)
                startSegment(false);
        }, delayMs);
    }

    private void finishDictation() {
        if (transcript.length() == 0) {
            finishListening(null, false, "No recibí una transcripción completa. Puedes volver a hablar.");
            return;
        }
        finishListening(transcript.toString(), false, null, segmentCount == 1 ? lastAlternatives : null);
    }

    private void startSegment(boolean probeLanguage) {
        if (listenCall == null || paused || destroyed || stopRequested) return;
        recognitionStarted = false;
        try {
            final SpeechRecognizer session = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            recognizer = session;
            session.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) {
                    if (recognizer == session) emitVoiceState("listening");
                }
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {
                    if (recognizer != session || stopRequested) return;
                    long now = android.os.SystemClock.elapsedRealtime();
                    if (now - lastLevelAt < 80) return;
                    lastLevelAt = now;
                    JSObject value = new JSObject();
                    value.put("level", Math.max(0d, Math.min(1d, (rmsdB + 2d) / 12d)));
                    notifyListeners("voiceLevel", value);
                }
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {
                    if (recognizer == session)
                        emitVoiceState(stopRequested ? "transcribing" : "listening");
                }
                @Override public void onError(int error) {
                    if (recognizer != session) return;
                    if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
                        // Si hubo un parcial pero no resultado definitivo, no perderlo silenciosamente:
                        // pedir revisión antes de ejecutar cualquier orden de ese dictado.
                        if (!currentPartial.isEmpty()) {
                            appendSegment(currentPartial);
                            reviewRequired = true;
                        }
                        if (stopRequested) finishDictation();
                        else restartSegment(220);
                    } else if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || error == SpeechRecognizer.ERROR_CLIENT || error == SpeechRecognizer.ERROR_SERVER) {
                        if (!currentPartial.isEmpty()) { appendSegment(currentPartial); reviewRequired = true; }
                        if (stopRequested) finishDictation();
                        else if (++consecutiveErrors <= 3) restartSegment(350L * consecutiveErrors);
                        else if (transcript.length() > 0) { reviewRequired = true; finishDictation(); }
                        else finishListening(null, false, recognitionError(error));
                    } else {
                        if (transcript.length() > 0) { reviewRequired = true; finishDictation(); }
                        else finishListening(null, false, recognitionError(error));
                    }
                }
                @Override public void onResults(Bundle results) {
                    if (recognizer != session) return;
                    ArrayList<String> texts = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    String text = texts != null && !texts.isEmpty() ? texts.get(0) : "";
                    if (text != null && !text.trim().isEmpty()) {
                        consecutiveErrors = 0;
                        JSArray alternatives = new JSArray();
                        float[] scores = results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
                        for (int i = 0; i < Math.min(texts.size(), 5); i++) {
                            String candidate = texts.get(i);
                            if (candidate == null || candidate.trim().isEmpty()) continue;
                            JSObject item = new JSObject();
                            item.put("text", candidate.trim());
                            if (scores != null && i < scores.length && scores[i] >= 0f && scores[i] <= 1f)
                                item.put("confidence", (double) scores[i]);
                            alternatives.put(item);
                        }
                        lastAlternatives = alternatives;
                        verifiedLanguage = recognitionLanguage;
                        appendSegment(text);
                    } else if (!currentPartial.isEmpty()) {
                        appendSegment(currentPartial);
                        reviewRequired = true;
                    }
                    if (stopRequested) finishDictation();
                    else restartSegment(180);
                }
                @Override public void onPartialResults(Bundle partialResults) {
                    if (recognizer != session || listenCall == null || partialResults == null) return;
                    ArrayList<String> candidates = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (candidates == null || candidates.isEmpty() || candidates.get(0) == null) return;
                    currentPartial = candidates.get(0).trim();
                    emitPartial(combined(currentPartial));
                }
                @Override public void onEvent(int eventType, Bundle params) {}
            });

            if (probeLanguage && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                session.checkRecognitionSupport(recognitionIntent("es-PE"), getContext().getMainExecutor(), new RecognitionSupportCallback() {
                    @Override public void onSupportResult(RecognitionSupport support) {
                        if (recognizer != session || recognitionStarted || stopRequested) return;
                        String best = support.getInstalledOnDeviceLanguages().stream()
                            .filter(tag -> "es".equals(Locale.forLanguageTag(tag.replace('_', '-')).getLanguage()))
                            .min(Comparator.comparingInt(tag -> localeRank(Locale.forLanguageTag(tag.replace('_', '-')))))
                            .orElse(null);
                        if (best == null) {
                            finishListening(null, false, "Android no informa un idioma español instalado para reconocimiento local.");
                            return;
                        }
                        verifiedLanguage = best.replace('_', '-');
                        startLocalRecognition(session, verifiedLanguage);
                    }
                    @Override public void onError(int error) {
                        if (recognizer == session && !recognitionStarted && !stopRequested) startLocalRecognition(session, "es-PE");
                    }
                });
                main.postDelayed(() -> {
                    if (recognizer == session && !recognitionStarted && !stopRequested) startLocalRecognition(session, "es-PE");
                }, 2500);
            } else startLocalRecognition(session, recognitionLanguage);
        } catch (Exception e) {
            if (transcript.length() > 0) { reviewRequired = true; finishDictation(); }
            else finishListening(null, false, "No se pudo iniciar el reconocimiento de voz local.");
        }
    }

    private void startLocalRecognition(SpeechRecognizer session, String tag) {
        if (recognizer != session || listenCall == null || recognitionStarted || stopRequested) return;
        recognitionStarted = true;
        recognitionLanguage = tag.replace('_', '-');
        try {
            session.startListening(recognitionIntent(recognitionLanguage));
            main.postDelayed(() -> {
                // Límite de un segmento, no de toda la conversación.
                if (recognizer == session && !stopRequested) {
                    try { session.stopListening(); } catch (Exception ignored) {}
                    main.postDelayed(() -> {
                        if (recognizer == session && !stopRequested) {
                            if (!currentPartial.isEmpty()) { appendSegment(currentPartial); reviewRequired = true; }
                            restartSegment(220);
                        }
                    }, 3000);
                }
            }, 45000);
        } catch (Exception e) {
            if (transcript.length() > 0) { reviewRequired = true; finishDictation(); }
            else finishListening(null, false, "No se pudo escuchar sin conexión.");
        }
    }

    private String recognitionError(int code) {
        switch (code) {
            case SpeechRecognizer.ERROR_NO_MATCH: return "No pude entenderte. Inténtalo otra vez.";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: return "No se detectó voz.";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: return "Falta permiso de micrófono.";
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
            case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE:
                return "El reconocimiento local no tiene disponible el idioma español.";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "El reconocedor local informó un error de red. No se intentará reconocimiento en línea.";
            default: return "El reconocimiento local no pudo terminar (código " + code + ").";
        }
    }

    private void finishListening(String text, boolean cancelled, String error) {
        finishListening(text, cancelled, error, null);
    }

    private void finishListening(String text, boolean cancelled, String error, JSArray alternatives) {
        PluginCall call = listenCall;
        SpeechRecognizer old = recognizer;
        listenCall = null;
        recognizer = null;
        recognitionStarted = false;
        if (old != null) {
            try { old.cancel(); } catch (Exception ignored) {}
            try { old.destroy(); } catch (Exception ignored) {}
        }
        emitVoiceState("idle");
        if (call == null) return;
        if (error != null) {
            call.reject(error);
        } else {
            JSObject result = new JSObject();
            result.put("text", text == null ? "" : text);
            result.put("language", recognitionLanguage);
            result.put("backend", activeBackend);
            if (alternatives != null) result.put("alternatives", alternatives);
            result.put("cancelled", cancelled);
            result.put("reviewRequired", reviewRequired);
            call.resolve(result);
        }
    }

    private void requestStop() {
        if (listenCall == null || stopRequested) return;
        stopRequested = true;
        if(streaming!=null){streaming.stop();emitVoiceState("transcribing");return;}
        SpeechRecognizer session = recognizer;
        if (session == null || !recognitionStarted) {
            finishDictation();
            return;
        }
        try {
            session.stopListening();
            main.postDelayed(() -> {
                if (recognizer == session && stopRequested) {
                    if (!currentPartial.isEmpty()) { appendSegment(currentPartial); reviewRequired = true; }
                    finishDictation();
                }
            }, 3500);
        } catch (Exception e) {
            if (!currentPartial.isEmpty()) { appendSegment(currentPartial); reviewRequired = true; }
            finishDictation();
        }
    }
    @PluginMethod
    public void stopListening(PluginCall call) {
        main.post(() -> { requestStop(); call.resolve(); });
    }

    @PluginMethod
    public void speak(PluginCall call) {
        main.post(() -> {
            if (destroyed || paused) {
                call.reject("Abre el asistente antes de reproducir voz.");
                return;
            }
            if (listenCall != null || speakCall != null || streaming != null) {
                call.reject("Espera a que termine la voz actual.");
                return;
            }
            try {
                String text = call.getString("text", "").trim();
                if(text.isEmpty()||text.length()>2000){
                    call.reject("El texto para voz debe contener entre 1 y 2000 caracteres.");return;
                }
                final String language=JKSpanishStreaming.language(call.getString("language","es"));
                String chosen=call.getString("voiceId","");
                // Spanish Piper cannot synthesize English. Keep speaker IDs for Supertonic.
                final String selected="en".equals(language)&&JKNeuralVoice.ID.equals(chosen)?"":chosen;
                boolean neural="es".equals(language)&&JKNeuralVoice.available(getContext());
                boolean superVoice=JKNeuralVoice.superAvailable(getContext());
                boolean explicitSuper=JKNeuralVoice.isSuper(selected);
                String neuralId=explicitSuper?selected:JKNeuralVoice.ID;
                // THE_TIME_VOICE_TONE_V3
                if("".equals(selected)&&superVoice)neuralId=JKNeuralVoice.superId(8);
                if(explicitSuper||JKNeuralVoice.ID.equals(selected)||("".equals(selected)&&(superVoice||neural))){
                    if(JKNeuralVoice.isSuper(neuralId)?!superVoice:!neural){
                        call.reject("La voz neuronal seleccionada no está integrada o el motor no es compatible.");return;
                    }
                    float speed=Math.max(.8f,Math.min(1.2f,call.getDouble("rate",.95).floatValue()));
                    float tone=Math.max(.8f,Math.min(1.2f,call.getDouble("pitch",1.0).floatValue()));
                    boolean isPreview="yes".equals(call.getString("preview","no"))&&text.length()<=180;
                    // If the same preview is already being generated, use it instead
                    // of starting a second computation. Other speech cancels it.
                    if(!isPreview||!previewKey(text,neuralId,speed,language).equals(previewKey))cancelPreview();
                    speakCall=call;
                    utteranceId=UUID.randomUUID().toString();
                    final String id=utteranceId;
                    neuralJob=JKNeuralVoice.start(getContext(),text,speed,tone,neuralId,language,isPreview,new JKNeuralVoice.Listener(){
                        @Override public void started(){main.post(()->{if(id.equals(utteranceId))emitVoiceState("speaking");});}
                        @Override public void finished(boolean cancelled,String error){main.post(()->{if(id.equals(utteranceId)){neuralJob=null;finishSpeech(id,cancelled,error);}});}
                    });
                    main.postDelayed(()->{if(id.equals(utteranceId)&&neuralJob!=null){
                        neuralJob.cancel();neuralJob=null;finishSpeech(id,false,"La síntesis neuronal tardó demasiado.");
                    }},360000);
                    return;
                }
                cancelPreview();
                List<Voice> voices=localVoices(language);
                if(voices.isEmpty()||tts==null){call.reject("en".equals(language)?"No offline English voice is installed.":"No hay una voz española instalada que funcione sin red.");return;}
                Voice voice = voices.stream().filter(v -> v.getName().equals(selected)).findFirst().orElse(voices.get(0));
                if (tts.setVoice(voice) != TextToSpeech.SUCCESS) {
                    call.reject("No se pudo activar esa voz local.");
                    return;
                }
                // No llama setLanguage ni selecciona voces de red o pendientes de instalación.
                Voice actual = tts.getVoice();
                if (actual == null || actual.isNetworkConnectionRequired()
                    || !voice.getName().equals(actual.getName())) {
                    call.reject("Android no confirmó la voz local seleccionada.");
                    return;
                }
                float rate = Math.max(0.8f, Math.min(1.2f, call.getDouble("rate", 0.95).floatValue()));
                float pitch = Math.max(0.8f, Math.min(1.2f, call.getDouble("pitch", 1.0).floatValue()));
                tts.setSpeechRate(rate);
                tts.setPitch(pitch);
                speakCall = call;
                utteranceId = UUID.randomUUID().toString();
                String id = utteranceId;
                int result = tts.speak(text, TextToSpeech.QUEUE_FLUSH, new Bundle(), id);
                if (result != TextToSpeech.SUCCESS) {
                    finishSpeech(id, false, "No se pudo reproducir la voz local.");
                    return;
                }
                main.postDelayed(() -> {
                    if (id.equals(utteranceId)) {
                        tts.stop();
                        finishSpeech(id, false, "La síntesis de voz tardó demasiado.");
                    }
                }, Math.min(180000, 15000 + text.length() * 90L));
            } catch (Exception e) {
                if (speakCall == call) finishSpeech(utteranceId, false, "No se pudo reproducir la voz local.");
                else call.reject("No se pudo reproducir la voz local.", e);
            }
        });
    }

    private void finishSpeech(String id, boolean cancelled, String error) {
        if (id == null || !id.equals(utteranceId)) return;
        PluginCall call = speakCall;
        speakCall = null;
        utteranceId = null;
        emitVoiceState("idle");
        if (call == null) return;
        if (error != null) call.reject(error);
        else {
            JSObject result = new JSObject();
            result.put("cancelled", cancelled);
            call.resolve(result);
        }
    }

    private void stopAll() {
        cancelPreview();
        if(streaming!=null)streaming.cancel();
        if (listenCall != null) finishListening(null, true, null);
        if(neuralJob!=null){
            neuralJob.cancel();neuralJob=null;
            if(speakCall!=null)finishSpeech(utteranceId,true,null);
        }
        if (speakCall != null && tts != null) {
            String id = utteranceId;
            tts.stop();
            finishSpeech(id, true, null);
        }
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        main.post(() -> {
            stopAll();
            call.resolve();
        });
    }

    @PluginMethod public void releaseRecognition(PluginCall call){
        JKSpanishStreaming.releaseCache();
        call.resolve();
    }

    private void emitVoiceState(String value) {
        JSObject state = new JSObject();
        state.put("state", value);
        notifyListeners("voiceState", state);
    }

    @Override protected void handleOnPause() {
        super.handleOnPause();
        main.post(() -> { paused = true; stopAll(); JKSpanishStreaming.releaseCache(); });
    }

    @Override protected void handleOnResume() {
        super.handleOnResume();
        main.post(() -> paused = false);
    }

    @Override protected void handleOnDestroy() {
        super.handleOnDestroy();
        main.post(() -> {
            destroyed = true;
            stopAll();
            JKSpanishStreaming.releaseCache();
            ++initGeneration;
            initPending = false;
            ttsInitialized = false;
            for (PluginCall call : statusCalls) call.reject("Se cerró el asistente.");
            statusCalls.clear();
            if (tts != null) {
                tts.shutdown();
                tts = null;
            }
            main.removeCallbacksAndMessages(null);
        });
    }
}

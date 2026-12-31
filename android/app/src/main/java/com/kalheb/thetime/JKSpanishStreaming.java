package com.kalheb.thetime;

import android.content.Context;
import android.app.ActivityManager;
import android.util.Log;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.SystemClock;
import android.os.Process;

import com.k2fsa.sherpa.onnx.OnlineModelConfig;
import com.k2fsa.sherpa.onnx.OnlineRecognizer;
import com.k2fsa.sherpa.onnx.OnlineRecognizerConfig;
import com.k2fsa.sherpa.onnx.OnlineStream;
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig;

import java.io.InputStream;
import java.util.Arrays;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Streaming ASR, audio solo en memoria, sin servidor ni SpeechRecognizer de
 * Android.
 */
final class JKSpanishStreaming {
    static final String BACKEND = "zipformer-es";
    static String language(String value){ return "en".equals(value)?"en":"es"; }
    static String backend(String lang){ return "zipformer-"+language(lang); }
    private static String assets(String lang){ return "jk-asr/"+language(lang)+"/"; }
    private final String language;
    private static final int SAMPLE_RATE = 16000;
    private static final int MAX_CHARS = 1500;
    private static final long MAX_MS = 300000L;
    private final Context context;
    private final Listener listener;
    private final ArrayBlockingQueue<short[]> frames = new ArrayBlockingQueue<>(750);
    private volatile boolean stopping, cancelled, captureDone;
    private volatile boolean overflow, limitReached;
    private volatile long stoppedAt;
    private volatile String captureFailure;
    private final StringBuilder committed = new StringBuilder();
    // Un único reconocedor compartido; cada dictado crea un stream independiente.
    private static final Object CACHE_LOCK=new Object();
    private static final ScheduledExecutorService CACHE_WORKER=Executors.newSingleThreadScheduledExecutor();
    private static final AtomicBoolean warmQueued=new AtomicBoolean();
    private static volatile boolean keepWanted;
    private static OnlineRecognizer cached;
    private static String cachedLanguage;
    private static boolean borrowed;
    private static long cacheEpoch;
    private final long startedAt=SystemClock.elapsedRealtime();
    private String lastPartial = "";

    private static boolean hasMemory(Context c,long minMB){
        ActivityManager manager=(ActivityManager)c.getSystemService(Context.ACTIVITY_SERVICE);
        if(manager==null)return false;
        ActivityManager.MemoryInfo info=new ActivityManager.MemoryInfo();
        manager.getMemoryInfo(info);
        return !info.lowMemory && info.availMem>=minMB*1024L*1024L;
    }
    private static OnlineRecognizer createRecognizer(Context context,String lang){
        final String assetPath=assets(lang);
        OnlineTransducerModelConfig transducer=new OnlineTransducerModelConfig();
        transducer.setEncoder(assetPath+"encoder.onnx");
        transducer.setDecoder(assetPath+"decoder.onnx");
        transducer.setJoiner(assetPath+"joiner.onnx");
        OnlineModelConfig models=new OnlineModelConfig();
        models.setTransducer(transducer);
        models.setTokens(assetPath+"tokens.txt");
        models.setNumThreads(Math.min(3,Math.max(2,Runtime.getRuntime().availableProcessors()/2)));
        models.setDebug(false);
        OnlineRecognizerConfig config=new OnlineRecognizerConfig();
        config.setModelConfig(models);
        config.setDecodingMethod("greedy_search");
        return new OnlineRecognizer(context.getAssets(),config);
    }
    private static void evictLocked(){
        if(cached!=null&&!borrowed){
            try{cached.release();}catch(Exception|LinkageError ex){Log.w("JKVoicePerf","Error al liberar ASR");}
            cached=null;cachedLanguage=null;cacheEpoch++;
        }
    }
    // Mientras el asistente siga visible, conserva el reconocedor hasta cinco
    // minutos. Comprueba RAM cada 30 s y libéralo antes si hay presión.
    private static void scheduleIdleLocked(Context context){
        final long epoch=++cacheEpoch;
        final long deadline=SystemClock.elapsedRealtime()+300000L;
        checkIdle(context.getApplicationContext(),epoch,deadline);
    }
    private static void checkIdle(Context context,long epoch,long deadline){
        CACHE_WORKER.schedule(()->{
            synchronized(CACHE_LOCK){
                if(epoch!=cacheEpoch||borrowed||cached==null)return;
                if(!keepWanted||!hasMemory(context,450)||SystemClock.elapsedRealtime()>=deadline){
                    Log.i("JKVoicePerf","cache_release=idle_or_memory");
                    evictLocked();
                }else checkIdle(context,epoch,deadline);
            }
        },30,TimeUnit.SECONDS);
    }
    static void warmUp(Context context){ warmUp(context,"es"); }
    static void warmUp(Context context,String lang){
        final String requested=language(lang);
        keepWanted=true;
        if(!warmQueued.compareAndSet(false,true))return;
        final Context c=context.getApplicationContext();
        CACHE_WORKER.execute(()->{
            try{
                synchronized(CACHE_LOCK){
                    if(!keepWanted||borrowed||!hasMemory(c,750))return;
                    if(cached!=null&&!requested.equals(cachedLanguage))evictLocked();
                    if(cached!=null)return;
                    long start=SystemClock.elapsedRealtime();
                    cached=createRecognizer(c,requested);cachedLanguage=requested;
                    Log.i("JKVoicePerf","warm_ms="+(SystemClock.elapsedRealtime()-start));
                    if(!keepWanted||!hasMemory(c,450))evictLocked();else scheduleIdleLocked(c);
                }
            }catch(Exception|LinkageError ex){Log.w("JKVoicePerf","Precarga no disponible");}
            finally{warmQueued.set(false);}
        });
    }
    static void releaseCache(){
        keepWanted=false;
        CACHE_WORKER.execute(()->{synchronized(CACHE_LOCK){if(!keepWanted)evictLocked();}});
    }
    private OnlineRecognizer borrowRecognizer(){
        synchronized(CACHE_LOCK){
            if(borrowed)throw new IllegalStateException("Ya existe un dictado en curso.");
            long start=SystemClock.elapsedRealtime();
            if(cached!=null&&!language.equals(cachedLanguage))evictLocked();
            boolean hit=cached!=null;
            if(cached==null){cached=createRecognizer(context,language);cachedLanguage=language;}
            borrowed=true;
            cacheEpoch++;
            Log.i("JKVoicePerf","cache_hit="+hit+" acquire_ms="+(SystemClock.elapsedRealtime()-start));
            return cached;
        }
    }
    private void returnRecognizer(OnlineRecognizer recognizer){
        synchronized(CACHE_LOCK){
            if(cached!=recognizer)return;
            borrowed=false;
            if(!keepWanted||!hasMemory(context,450))evictLocked();
            else scheduleIdleLocked(context);
        }
    }
    // THE_TIME_RESPUESTA_V5
    private boolean sawPartial;

    interface Listener {
        void onReady();

        void onPartial(String text);

        void onLevel(double level);

        void onFinished(String text, boolean cancelled, boolean review, String error);
    }

    JKSpanishStreaming(Context context, Listener listener) { this(context,"es",listener); }
    JKSpanishStreaming(Context context,String lang,Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
        this.language = language(lang);
    }

    static boolean assetsAvailable(Context context){ return assetsAvailable(context,"es"); }
    static boolean assetsAvailable(Context context,String lang) {
        for (String file : new String[] { "encoder.onnx", "decoder.onnx", "joiner.onnx", "tokens.txt" }) {
            try (InputStream in = context.getAssets().open(assets(lang) + file)) {
                if (in.read() < 0)
                    return false;
            } catch (Exception ex) {
                return false;
            }
        }
        return true;
    }

    void start() {
        keepWanted=true;
        new Thread(this::run, "JK-ASR-"+language).start();
    }

    void stop() {
        if(stoppedAt==0)stoppedAt=SystemClock.elapsedRealtime();
        stopping = true;
    }

    void cancel() {
        cancelled = true;
        stopping = true;
    }

    // THE_TIME_MIC_ROUTE_V1: prefer the normal mic; retry a different route
    // only if the first source fails or delivers near-zero PCM at startup.
    private static final int MIC_SIGNAL_PEAK = 8;
    private static final int MIC_PROBE_SAMPLES = SAMPLE_RATE;

    private static void closeCaptureMic(AudioRecord mic) {
        if (mic == null) return;
        try { mic.stop(); } catch (Exception ignored) {}
        try { mic.release(); } catch (Exception ignored) {}
    }

    private AudioRecord openCaptureMic(int source, int minimum) {
        if (stopping || cancelled) return null;
        AudioRecord mic = null;
        boolean opened = false;
        try {
            mic = new AudioRecord(source, SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT,
                    Math.max(minimum * 2, SAMPLE_RATE * 2));
            if (mic.getState() != AudioRecord.STATE_INITIALIZED)
                throw new IllegalStateException("No pude inicializar el micrófono.");
            if (stopping || cancelled) return null;
            mic.startRecording();
            if (mic.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING)
                throw new IllegalStateException("No pude comenzar la grabación.");
            opened = true;
            return mic;
        } finally {
            if (!opened) closeCaptureMic(mic);
        }
    }

    private void capture() {
        AudioRecord mic = null;
        final int[] sources = {MediaRecorder.AudioSource.MIC,
                MediaRecorder.AudioSource.VOICE_RECOGNITION};
        int route = 0;
        long totalSamples = 0;
        long routeSamples = 0;
        int totalPeak = 0;
        int routePeak = 0;
        try {
            Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO);
            int minimum = AudioRecord.getMinBufferSize(SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (minimum <= 0)
                throw new IllegalStateException("Micrófono incompatible con 16 kHz.");
            if (stopping || cancelled) return;
            try {
                mic = openCaptureMic(sources[route], minimum);
            } catch (SecurityException ex) {
                throw ex;
            } catch (RuntimeException ex) {
                Log.w("JKVoicePerf", "mic_route_open_failed source=" + sources[route], ex);
                if (stopping || cancelled) return;
                route++;
                mic = openCaptureMic(sources[route], minimum);
            }
            if (mic == null || stopping || cancelled) return;
            Log.i("JKVoicePerf", "mic_ready_ms=" + (SystemClock.elapsedRealtime()-startedAt)
                    + " source=" + sources[route]);
            listener.onReady();
            short[] samples = new short[640];
            long lastLevel = 0;
            long start = SystemClock.elapsedRealtime();
            while (!stopping && !cancelled) {
                if (SystemClock.elapsedRealtime() - start >= MAX_MS) {
                    limitReached = true;
                    stopping = true;
                    break;
                }
                int count = mic.read(samples, 0, samples.length);
                if (count <= 0) {
                    if (!stopping && !cancelled && route == 0 && routePeak <= MIC_SIGNAL_PEAK) {
                        Log.w("JKVoicePerf", "mic_route_retry read=" + count + " source=" + sources[route]);
                        closeCaptureMic(mic);
                        mic = null;
                        route++;
                        routeSamples = 0;
                        routePeak = 0;
                        mic = openCaptureMic(sources[route], minimum);
                        if (mic == null || stopping || cancelled) break;
                        Log.i("JKVoicePerf", "mic_route_ready source=" + sources[route]);
                        continue;
                    }
                    if (!stopping && !cancelled)
                        captureFailure = "Se interrumpió el micrófono.";
                    break;
                }
                double sq = 0;
                int peak = 0;
                for (int i = 0; i < count; i++) {
                    int value = samples[i];
                    peak = Math.max(peak, Math.abs(value));
                    double v = value / 32768.0;
                    sq += v * v;
                }
                totalSamples += count;
                routeSamples += count;
                totalPeak = Math.max(totalPeak, peak);
                routePeak = Math.max(routePeak, peak);
                double rms = Math.sqrt(sq / count);
                long now = SystemClock.elapsedRealtime();
                if (now - lastLevel >= 80L) {
                    lastLevel = now;
                    listener.onLevel(Math.min(1.0, Math.sqrt(rms) * 3.0));
                }
                if (cancelled) break;
                // Preserve captured PCM and the same recognizer stream on route changes.
                if (!frames.offer(Arrays.copyOf(samples, count))) {
                    overflow = true;
                    stopping = true;
                    break;
                }
                if (route == 0 && routeSamples >= MIC_PROBE_SAMPLES
                        && routePeak <= MIC_SIGNAL_PEAK && !stopping && !cancelled) {
                    Log.w("JKVoicePerf", "mic_route_retry near_zero source=" + sources[route]
                            + " samples=" + routeSamples + " peak=" + routePeak);
                    closeCaptureMic(mic);
                    mic = null;
                    route++;
                    routeSamples = 0;
                    routePeak = 0;
                    mic = openCaptureMic(sources[route], minimum);
                    if (mic == null || stopping || cancelled) break;
                    Log.i("JKVoicePerf", "mic_route_ready source=" + sources[route]);
                }
            }
            if (!cancelled && captureFailure == null && totalSamples >= SAMPLE_RATE / 2
                    && totalPeak <= MIC_SIGNAL_PEAK)
                captureFailure = "No llegó señal útil del micrófono. Habla un poco más y vuelve a intentarlo.";
        } catch (Exception ex) {
            if (!stopping && !cancelled)
                captureFailure = "No pude grabar la voz local: " + ex.getMessage();
            Log.w("JKVoicePerf", "mic_capture_error source=" + sources[route], ex);
        } finally {
            closeCaptureMic(mic);
            Log.i("JKVoicePerf", "mic_capture_end source=" + sources[route]
                    + " samples=" + totalSamples + " peak=" + totalPeak);
            captureDone = true;
        }
    }

    private String combined(String part) {
        String p = committed.toString().trim();
        String s = part == null ? "" : part.trim();
        return p.isEmpty() ? s : s.isEmpty() ? p : p + " " + s;
    }

    private void append(String text) {
        String all = combined(text);
        if (all.length() >= MAX_CHARS) {
            all = all.substring(0, MAX_CHARS);
            limitReached = true;
            stopping = true;
        }
        committed.setLength(0);
        committed.append(all);
        lastPartial = all;
        listener.onPartial(all);
    }

    private void decodeReady(OnlineRecognizer recognizer, OnlineStream stream) {
        while (!cancelled && recognizer.isReady(stream))
            recognizer.decode(stream);
    }

    private void run() {
        OnlineRecognizer recognizer = null;
        OnlineStream stream = null;
        Thread capture = null;
        String error = null;
        boolean review = false;
        String result = "";
        try {
            // Empieza a capturar desde el toque. El PCM se guarda temporalmente
            // en una cola mientras el decodificador termina de cargar.
            if(cancelled||stopping)return;
            capture = new Thread(this::capture, "JK-Mic-PCM");
            capture.start();
            recognizer=borrowRecognizer();
            if(cancelled)return;
            stream=recognizer.createStream("");
            while (!cancelled && (!captureDone || !frames.isEmpty())) {
                short[] raw = frames.poll(50, TimeUnit.MILLISECONDS);
                if (raw == null)
                    continue;
                float[] samples = new float[raw.length];
                for (int i = 0; i < raw.length; i++)
                    samples[i] = raw[i] / 32768.0f;
                stream.acceptWaveform(samples, SAMPLE_RATE);
                decodeReady(recognizer, stream);
                if (cancelled)
                    break;
                String segment = recognizer.getResult(stream).getText().trim();
                String full = combined(segment);
                if (full.length() >= MAX_CHARS) {
                    append(segment);
                    limitReached = true;
                    stopping = true;
                    break;
                }
                if (!full.equals(lastPartial)) {
                    lastPartial = full;
                    if(!sawPartial&&!full.isEmpty()){
                        sawPartial=true;
                        Log.i("JKVoicePerf","ASR primera parcial ms="+(SystemClock.elapsedRealtime()-startedAt));
                    }
                    listener.onPartial(full);
                }
                // Solo reinicia el decodificador. El AudioRecord sigue abierto y
                // la cola conserva las muestras durante las pausas y el reset.
                if (recognizer.isEndpoint(stream) && !segment.isEmpty()) {
                    append(segment);
                    recognizer.reset(stream);
                }
            }
            if (!cancelled && committed.length() < MAX_CHARS) {
                stream.acceptWaveform(new float[SAMPLE_RATE], SAMPLE_RATE);
                decodeReady(recognizer, stream);
                String tail = recognizer.getResult(stream).getText().trim();
                // Show the earliest decoded hypothesis while preserving full right-context.
                String partial=combined(tail);
                if(!partial.isEmpty()&&!partial.equals(lastPartial)){
                    lastPartial=partial;
                    listener.onPartial(partial);
                }
                stream.acceptWaveform(new float[SAMPLE_RATE], SAMPLE_RATE);
                decodeReady(recognizer,stream);
                tail=recognizer.getResult(stream).getText().trim();
                append(tail);
            }
            result = committed.toString().trim();
            if (result.isEmpty() && !lastPartial.isEmpty()) {
                result = lastPartial;
                review = true;
            }
            review = review || overflow || limitReached || captureFailure != null;
            if (result.isEmpty() && !cancelled)
                error = captureFailure != null ? captureFailure : "No detecté palabras. Puedes repetir el mensaje.";
        } catch (Exception | LinkageError ex) {
            releaseCache();
            result = lastPartial;
            review = !result.isEmpty();
            if (!review)
                error = ("en".equals(language)?"Could not use the English recognizer: ":"No pude usar el reconocedor español: ") + ex.getMessage()
                        + ". Puedes usar el reconocedor Android.";
        } finally {
            stopping = true;
            if (capture != null) {
                try {
                    capture.join(1500L);
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                }
            }
            frames.clear();
            if (stream != null)
                try {
                    stream.release();
                } catch (Exception ignored) {
                }
            if(recognizer!=null)returnRecognizer(recognizer);
            if(stoppedAt>0)Log.i("JKVoicePerf","finish_wait_ms="+(SystemClock.elapsedRealtime()-stoppedAt));
            listener.onFinished(result, cancelled, review, error);
        }
    }
}

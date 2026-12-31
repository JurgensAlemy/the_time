package com.kalheb.thetime;

import android.content.Context;
import android.content.res.AssetManager;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.SystemClock;
import java.io.File;
import java.io.InputStream;
import java.io.FileOutputStream;
import java.lang.reflect.Method;
import java.util.Collections;
import java.util.Map;
import android.util.Log;
import java.text.BreakIterator;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * Optional bundled Piper / Supertonic 3 voices, using the existing sherpa-onnx Android runtime.
 * No network, no recording, no cloud synthesis. Reflection is deliberate: older AARs
 * without the Kotlin TTS API keep the existing Android voice working.
 */
final class JKNeuralVoice {
    static final String ID="piper-es-MX-ald-medium";
    static final String ASSETS="jk-voice/ald-v1";
    static final String MODEL="es_MX-ald-medium.onnx";
    static final String SUPER_PREFIX="supertonic-es-";
    static final String SUPER_ASSETS="jk-voice/supertonic3-v1";
    private static final String[] SUPER_FILES={
        "duration_predictor.int8.onnx","text_encoder.int8.onnx","vector_estimator.int8.onnx",
        "vocoder.int8.onnx","tts.json","unicode_indexer.bin","voice.bin"
    };
    private static final String[] SUPER_SETTERS={
        "setDurationPredictor","setTextEncoder","setVectorEstimator","setVocoder",
        "setTtsJson","setUnicodeIndexer","setVoiceStyle"
    };
    static boolean isSuper(String id){return id!=null&&id.matches("supertonic-es-[0-9]");}
    static String superId(int sid){return SUPER_PREFIX+sid;}
    static boolean superBundled(Context context){
        try{
            for(String file:SUPER_FILES)try(InputStream in=context.getAssets().open(SUPER_ASSETS+"/"+file)){
                if(in.read()<0)return false;
            }
            return true;
        }catch(Exception e){return false;}
    }
    static boolean superAvailable(Context context){
        if(!superBundled(context))return false;
        try{
            ClassLoader l=JKNeuralVoice.class.getClassLoader();
            Class<?> model=Class.forName(API+"OfflineTtsSupertonicModelConfig",false,l);
            Class<?> models=Class.forName(API+"OfflineTtsModelConfig",false,l);
            Class<?> cfg=Class.forName(API+"OfflineTtsConfig",false,l);
            Class<?> gen=Class.forName(API+"GenerationConfig",false,l);
            Class<?> engine=Class.forName(API+"OfflineTts",false,l);
            model.getConstructor();models.getConstructor();cfg.getConstructor();gen.getConstructor();
            for(String setter:SUPER_SETTERS)model.getMethod(setter,String.class);
            models.getMethod("setSupertonic",model);
            gen.getMethod("setExtra",Map.class);gen.getMethod("setSid",int.class);
            gen.getMethod("setSpeed",float.class);gen.getMethod("setNumSteps",int.class);
            engine.getConstructor(AssetManager.class,cfg);
            engine.getMethod("generateWithConfig",String.class,gen);
            engine.getMethod("release");
            return true;
        }catch(Exception|LinkageError e){return false;}
    }
    private static final String API="com.k2fsa.sherpa.onnx.";
    private static final ExecutorService WORKER=Executors.newSingleThreadExecutor(r->{
        Thread t=new Thread(r,"JK-Piper-Speech");
        t.setDaemon(true);
        return t;
    });
    interface Listener { void started(); void finished(boolean cancelled,String error); }

    static boolean bundled(Context context) {
        try {
            AssetManager assets=context.getAssets();
            for(String name:new String[]{MODEL,"tokens.txt","espeak-ng-data/phondata","espeak-ng-data/es_dict"}){
                try(InputStream stream=assets.open(ASSETS+"/"+name)){if(stream.read()<0)return false;}
            }
            return true;
        } catch(Exception error){return false;}
    }

    static boolean available(Context context) {
        if(!bundled(context))return false;
        try {
            ClassLoader loader=JKNeuralVoice.class.getClassLoader();
            Class<?> vits=Class.forName(API+"OfflineTtsVitsModelConfig",false,loader);
            Class<?> models=Class.forName(API+"OfflineTtsModelConfig",false,loader);
            Class<?> cfg=Class.forName(API+"OfflineTtsConfig",false,loader);
            Class<?> engine=Class.forName(API+"OfflineTts",false,loader);
            Class<?> audio=Class.forName(API+"GeneratedAudio",false,loader);
            vits.getConstructor();models.getConstructor();cfg.getConstructor();
            vits.getMethod("setDataDir",String.class);
            models.getMethod("setVits",vits);cfg.getMethod("setModel",models);
            engine.getConstructor(AssetManager.class,cfg);
            engine.getMethod("generate",String.class,int.class,float.class);
            engine.getMethod("release");
            audio.getMethod("getSamples");audio.getMethod("getSampleRate");
            return true;
        } catch(Exception|LinkageError error){return false;}
    }

    // THE_TIME_VOICE_TONE_V3
    // Only the latest synthesized reply is cached in RAM. Never persisted.
    private static final class SavedAudio {
        final String text,voiceId,language;
        final float rate;
        final int hz;
        final short[] pcm;
        final long time=SystemClock.elapsedRealtime();
        SavedAudio(String text,String voiceId,String language,float rate,int hz,short[] pcm){
            this.text=text;this.voiceId=voiceId;this.language=language;this.rate=rate;this.hz=hz;this.pcm=pcm;
        }
    }
    // THE_TIME_RESPUESTA_V5: bounded PCM caches, worker owns all synthesis.
    private static SavedAudio lastAudio, previewAudio;
    static Job prepare(Context context,String text,float rate,String voiceId,String language,Listener listener) {
        Job job=new Job(context.getApplicationContext(),text,rate,1f,voiceId,language,listener,true,true);
        WORKER.execute(job::run);
        return job;
    }
    static Job start(Context context,String text,float rate,float pitch,String voiceId,String language,boolean preview,Listener listener) {
        Job job=new Job(context.getApplicationContext(),text,rate,pitch,voiceId,language,listener,false,preview);
        WORKER.execute(job::run);
        return job;
    }

    static final class Job {
        final Context context;
        final String text;
        final float rate,pitch;
        final String voiceId,language;
        final Listener listener;
        final AtomicBoolean cancelled=new AtomicBoolean();
        private AudioTrack track;
        final boolean prepareOnly,preview;
        final long requestedAt=SystemClock.elapsedRealtime();
        private static final short[] END=new short[0];
        private final class Playback {
            final LinkedBlockingQueue<short[]> queue=new LinkedBlockingQueue<>();
            final AtomicBoolean aborted=new AtomicBoolean();
            volatile Exception failure;
            final Thread thread;
            Playback(int hz){
                thread=new Thread(()->{
                    try{playBlocks(hz,()->queue.poll(100,TimeUnit.MILLISECONDS),aborted);}
                    catch(Exception e){failure=e;}
                },"JK-Audio-Playback");
                thread.setDaemon(true);
                thread.start();
            }
            void add(short[] pcm)throws Exception{
                if(failure!=null)throw failure;
                queue.offer(pcm);
            }
            void finish()throws Exception{
                queue.offer(END);
                while(thread.isAlive()&&!cancelled.get())thread.join(100);
                if(failure!=null)throw failure;
            }
            void abort(){
                aborted.set(true);
                queue.clear();queue.offer(END);
                try{thread.join(2500);}catch(InterruptedException e){Thread.currentThread().interrupt();}
            }
        }
        interface PcmSource { short[] next() throws Exception; }
        Job(Context context,String text,float rate,float pitch,String voiceId,String language,Listener listener,boolean prepareOnly,boolean preview){
            this.context=context;this.text=text;this.rate=rate;this.pitch=pitch;this.voiceId=voiceId;this.language=JKSpanishStreaming.language(language);this.listener=listener;this.prepareOnly=prepareOnly;this.preview=preview;
        }
        synchronized void cancel(){
            cancelled.set(true);
            if(track!=null)try{track.pause();track.flush();}catch(IllegalStateException ignored){}
        }
        void run(){
            Object tts=null;
            Playback playback=null;
            String error=null;
            try {
                if(cancelled.get())return;
                final long begun=SystemClock.elapsedRealtime();
                SavedAudio saved=preview?previewAudio:lastAudio;
                if(saved!=null&&begun-saved.time<(preview?300000:120000)&&saved.voiceId.equals(voiceId)&&saved.language.equals(language)&&saved.text.equals(text)&&Float.compare(saved.rate,rate)==0){
                    Log.i("JKVoicePerf","TTS cache hit");
                    if(!prepareOnly)play(saved.pcm,saved.hz);
                    return;
                }
                if(preview)previewAudio=null;else lastAudio=null;
                final boolean useSuper=isSuper(voiceId);
                if(!useSuper&&"en".equals(language))throw new IllegalStateException("English requires Supertonic or an English Android voice.");
                File root=useSuper?prepareSuperFiles(context,cancelled):prepareFiles(context,cancelled);
                if(cancelled.get())return;
                Class<?> modelsClass=Class.forName(API+"OfflineTtsModelConfig");
                Object models=modelsClass.getConstructor().newInstance();
                if(useSuper){
                    Class<?> superClass=Class.forName(API+"OfflineTtsSupertonicModelConfig");
                    Object superConfig=superClass.getConstructor().newInstance();
                    for(int i=0;i<SUPER_FILES.length;i++)
                        set(superConfig,SUPER_SETTERS[i],String.class,new File(root,SUPER_FILES[i]).getAbsolutePath());
                    set(models,"setSupertonic",superClass,superConfig);
                }else{
                    Class<?> vitsClass=Class.forName(API+"OfflineTtsVitsModelConfig");
                    Object vits=vitsClass.getConstructor().newInstance();
                    set(vits,"setModel",String.class,new File(root,MODEL).getAbsolutePath());
                    set(vits,"setTokens",String.class,new File(root,"tokens.txt").getAbsolutePath());
                    set(vits,"setDataDir",String.class,new File(root,"espeak-ng-data").getAbsolutePath());
                    set(vits,"setNoiseScale",float.class,0.50f);
                    set(vits,"setNoiseScaleW",float.class,0.333f);
                    set(models,"setVits",vitsClass,vits);
                }
                // THE_TIME_NATURAL_V4: use up to four CPU threads, without parallel engines.
                int threads=useSuper?Math.min(4,Math.max(1,Runtime.getRuntime().availableProcessors()/2)):2;
                set(models,"setNumThreads",int.class,threads);
                set(models,"setDebug",boolean.class,false);
                Class<?> configClass=Class.forName(API+"OfflineTtsConfig");
                Object config=configClass.getConstructor().newInstance();
                set(config,"setModel",modelsClass,models);
                set(config,"setMaxNumSentences",int.class,1);
                Class<?> ttsClass=Class.forName(API+"OfflineTts");
                if(cancelled.get())return;
                tts=ttsClass.getConstructor(AssetManager.class,configClass).newInstance(null,config);
                final long readyAt=SystemClock.elapsedRealtime();
                Log.i("JKVoicePerf","TTS modelo listo ms="+(readyAt-begun)+" hilos="+threads+(useSuper?" pasos=5":""));
                Method generate;
                Object generation=null;
                if(useSuper){
                    Class<?> genClass=Class.forName(API+"GenerationConfig");
                    generation=genClass.getConstructor().newInstance();
                    set(generation,"setExtra",Map.class,Collections.singletonMap("lang",language));
                    set(generation,"setSpeed",float.class,rate);
                    // Five diffusion steps: lower synthesis cost, verify the audible quality on device.
                    set(generation,"setNumSteps",int.class,5);
                    set(generation,"setSid",int.class,Integer.parseInt(voiceId.substring(SUPER_PREFIX.length())));
                    generate=ttsClass.getMethod("generateWithConfig",String.class,genClass);
                }else{
                    generate=ttsClass.getMethod("generate",String.class,int.class,float.class);
                }
                // Natural phrases, with an initial buffer to overlap synthesis and playback.
                // No native callback: keep the proven generateWithConfig JNI path.
                List<short[]> audio=new ArrayList<>();
                int hz=0,total=0;
                List<String> parts=segments(text,useSuper);
                short[] previous=null;
                String previousText=null;
                int partIndex=0,queued=0;
                long slowest=0;
                for(String segment:parts){
                    long partStart=SystemClock.elapsedRealtime();
                    if(cancelled.get())return;
                    Object generated=useSuper?generate.invoke(tts,segment,generation):generate.invoke(tts,segment,0,rate);
                    if(cancelled.get())return;
                    float[] samples=(float[])generated.getClass().getMethod("getSamples").invoke(generated);
                    int sampleRate=((Number)generated.getClass().getMethod("getSampleRate").invoke(generated)).intValue();
                    if(samples==null||samples.length==0||sampleRate<8000||sampleRate>48000||samples.length>sampleRate*120)
                        throw new IllegalStateException("Audio neuronal inválido");
                    if(hz!=0&&hz!=sampleRate)throw new IllegalStateException("Frecuencia de audio variable");
                    hz=sampleRate;
                    if(total+samples.length>hz*180)throw new IllegalStateException("Respuesta de voz demasiado larga");
                    short[] pcm=new short[samples.length];
                    for(int i=0;i<samples.length;i++){
                        float v=Float.isFinite(samples[i])?samples[i]:0f;
                        pcm[i]=(short)Math.round(Math.max(-1f,Math.min(1f,v))*32767f);
                    }
                    // Add only missing silence between punctuation-delimited parts. Existing
                    // model pauses are respected and silence is not added at an arbitrary wrap.
                    if(previous!=null&&useSuper){
                        int desired=Math.round(hz*pauseMs(previousText)/1000f);
                        int existing=quietEdge(previous,hz,true)+quietEdge(pcm,hz,false);
                        int pad=Math.max(0,desired-existing);
                        if(total+pad+pcm.length>hz*180)throw new IllegalStateException("Respuesta de voz demasiado larga");
                        if(pad>0){audio.add(new short[pad]);total+=pad;}
                    }
                    audio.add(pcm);
                    total+=pcm.length;
                    previous=pcm;
                    previousText=segment;
                    partIndex++;
                    slowest=Math.max(slowest,SystemClock.elapsedRealtime()-partStart);
                    long bufferedMs=Math.round(total*1000.0/hz);
                    // Start once the first buffer is useful. Cap the target so slow
                    // CPUs can still begin before a long answer has fully rendered.
                    long target=Math.max(1300L,Math.min(2400L,slowest+200L));
                    // An intelligible first block can play while the next one is generated.
                    // Retain a buffer on slow CPUs instead of starting after a tiny greeting.
                    if(!prepareOnly&&playback==null&&(partIndex==parts.size()||bufferedMs>=target)){
                        playback=new Playback(hz);
                    }
                    if(playback!=null){
                        while(queued<audio.size())playback.add(audio.get(queued++));
                    }
                }
                if(cancelled.get()||total==0)return;
                // Release model as soon as generation completes; playback may continue.
                ttsClass.getMethod("release").invoke(tts);
                tts=null;
                if(cancelled.get())return;
                Log.i("JKVoicePerf","TTS sintesis ms="+(SystemClock.elapsedRealtime()-readyAt)+" audio ms="+Math.round(total*1000.0/hz)+" partes="+parts.size());
                if(total<=2000000){
                    short[] joined=new short[total];
                    int offset=0;
                    for(short[] part:audio){System.arraycopy(part,0,joined,offset,part.length);offset+=part.length;}
                    SavedAudio entry=new SavedAudio(text,voiceId,language,rate,hz,joined);
                    if(preview)previewAudio=entry;else lastAudio=entry;
                }else if(prepareOnly)throw new IllegalStateException("Muestra de voz demasiado larga");
                audio.clear();
                if(!prepareOnly){
                    if(playback==null)throw new IllegalStateException("Sin audio para reproducir");
                    playback.finish();
                }
            } catch(Exception|LinkageError e){
                if(!cancelled.get()){
                    Log.e("JKNeuralVoice","Fallo de síntesis "+voiceId,e);
                    error="No se pudo reproducir "+(isSuper(voiceId)?"Supertonic":"Piper")+". Comprueba el modelo y el motor de voz o elige otra voz.";
                }
            } finally {
                if(playback!=null)playback.abort();
                if(tts!=null)try{tts.getClass().getMethod("release").invoke(tts);}catch(Throwable ignored){}
                listener.finished(cancelled.get(),error);
            }
        }
        private void play(short[] pcm,int hz) throws Exception {
            final boolean[] sent={false};
            playBlocks(hz,()->{if(sent[0])return END;sent[0]=true;return pcm;},new AtomicBoolean());
        }
        private void playBlocks(int hz,PcmSource source,AtomicBoolean aborted) throws Exception {
            int minimum=AudioTrack.getMinBufferSize(hz,AudioFormat.CHANNEL_OUT_MONO,AudioFormat.ENCODING_PCM_16BIT);
            if(minimum<=0)throw new IllegalStateException("Formato de audio incompatible");
            int bufferBytes=Math.max(minimum,hz*2/3);
            AudioTrack output=new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(hz)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STREAM).setBufferSizeInBytes(bufferBytes).build();
            try{
                if(output.getState()!=AudioTrack.STATE_INITIALIZED)throw new IllegalStateException("AudioTrack");
                synchronized(this){
                    if(cancelled.get()||aborted.get())return;
                    track=output;
                    output.play();
                    // Pitch is applied at playback, preserving synthesis speed.
                    if(Math.abs(pitch-1f)>.005f){
                        try{
                            output.setPlaybackParams(new android.media.PlaybackParams()
                                .allowDefaults().setSpeed(1f).setPitch(pitch)
                                .setAudioFallbackMode(android.media.PlaybackParams.AUDIO_FALLBACK_MODE_DEFAULT));
                        }catch(IllegalArgumentException|IllegalStateException e){
                            Log.w("JKNeuralVoice","El dispositivo no admitió el ajuste de tono",e);
                        }
                    }
                    Log.i("JKVoicePerf","TTS inicio ms="+(SystemClock.elapsedRealtime()-requestedAt));
                    listener.started();
                }
                int sent=0;
                long waitingSince=0;
                while(!cancelled.get()&&!aborted.get()){
                    short[] pcm=source.next();
                    if(pcm==null){
                        if(waitingSince==0)waitingSince=SystemClock.elapsedRealtime();
                        continue;
                    }
                    if(waitingSince!=0){
                        long wait=SystemClock.elapsedRealtime()-waitingSince;
                        if(wait>=300)Log.i("JKVoicePerf","TTS espera bloque ms="+wait);
                        waitingSince=0;
                    }
                    if(pcm.length==0)break;
                    int offset=0;
                    long lastProgress=SystemClock.elapsedRealtime();
                    while(!cancelled.get()&&!aborted.get()&&offset<pcm.length){
                        int length=Math.min(hz/5,pcm.length-offset);
                        int written=output.write(pcm,offset,length,AudioTrack.WRITE_NON_BLOCKING);
                        if(cancelled.get()||aborted.get())return;
                        if(written<0)throw new IllegalStateException("AudioTrack: "+written);
                        if(written==0){
                            if(SystemClock.elapsedRealtime()-lastProgress>8000)throw new IllegalStateException("AudioTrack sin avance");
                            Thread.sleep(12);
                        }else{offset+=written;sent+=written;lastProgress=SystemClock.elapsedRealtime();}
                    }
                }
                long deadline=SystemClock.elapsedRealtime()+5000;
                while(!cancelled.get()&&!aborted.get()&&output.getPlaybackHeadPosition()<sent&&SystemClock.elapsedRealtime()<deadline)
                    Thread.sleep(24);
                if(!cancelled.get()&&!aborted.get()&&output.getPlaybackHeadPosition()<sent)
                    throw new IllegalStateException("AudioTrack no terminó");
            } finally {
                synchronized(this){
                    if(track==output)track=null;
                    try{output.stop();}catch(IllegalStateException ignored){}
                    output.release();
                }
            }
        }
    }

    private static void set(Object obj,String method,Class<?> type,Object value)throws Exception{
        obj.getClass().getMethod(method,type).invoke(obj,value);
    }

    // Preserve punctuation; select natural clauses instead of pausing at arbitrary marks.
    static List<String> segments(String text,boolean clauses){
        List<String> chunks=new ArrayList<>();
        BreakIterator sentences=BreakIterator.getSentenceInstance(new Locale("es","MX"));
        sentences.setText(text);
        int first=sentences.first(),clauseBudget=8;
        for(int end=sentences.next();end!=BreakIterator.DONE;first=end,end=sentences.next()){
            String item=text.substring(first,end).trim();
            while(item.length()>(clauses?145:280)){
                int limit=clauses?145:280;
                int split=item.lastIndexOf(' ',limit);
                if(split<50)split=item.offsetByCodePoints(0,Math.min(limit-5,item.codePointCount(0,item.length())));
                addSpeechPart(chunks,item.substring(0,split).trim());
                item=item.substring(split).trim();
            }
            if(clauses&&clauseBudget>0){
                while(clauseBudget>0){
                    int cut=clauseCut(item);
                    if(cut<=0)break;
                    addSpeechPart(chunks,item.substring(0,cut).trim());
                    item=item.substring(cut).trim();
                    clauseBudget--;
                }
            }
            addSpeechPart(chunks,item);
        }
        return chunks;
    }

    private static void addSpeechPart(List<String> chunks,String part){
        if(!part.isEmpty())chunks.add(part);
    }

    private static int clauseCut(String item){
        // Avoid decimal commas, URLs, and short enumeration items. Keep punctuation for prosody.
        for(int i=1;i<item.length()-1;i++){
            char c=item.charAt(i);
            if(c!=','&&c!=';'&&c!=':')continue;
            if(!Character.isWhitespace(item.charAt(i+1)))continue;
            String before=item.substring(0,i+1).trim();
            String after=item.substring(i+1).trim();
            boolean greeting=before.toLowerCase(Locale.ROOT).matches("(hola|sí|si|no|claro|bueno|oye|bien|gracias|cuéntame|por supuesto)[,;:]");
            if(after.length()<(greeting?4:10))continue;
            if((before.length()>=24||greeting)&&Character.isLetter(after.charAt(0)))return i+1;
            if((before.length()>=24||greeting)&&(after.charAt(0)=='¿'||after.charAt(0)=='¡'))return i+1;
        }
        return -1;
    }

    static int pauseMs(String part){
        String s=part.trim();
        for(int i=s.length()-1;i>=0;i--){
            char c=s.charAt(i);
            if(Character.isWhitespace(c)||c=='"'||c=='\''||c=='”'||c=='’'||c=='»'||c==')'||c==']')continue;
            if(c==',')return 160;
            if(c==';'||c==':')return 220;
            if(c=='?'||c=='!')return 310;
            if(c=='.'||c=='…')return 280;
            break;
        }
        return 65;
    }

    static int quietEdge(short[] pcm,int hz,boolean tail){
        int count=0,limit=Math.min(pcm.length,hz/2);
        for(int i=0;i<limit;i++){
            int at=tail?pcm.length-1-i:i;
            if(Math.abs((int)pcm[at])>180)break;
            count++;
        }
        return count;
    }

    private static File prepareSuperFiles(Context context,AtomicBoolean cancelled)throws Exception{
        File root=new File(context.getNoBackupFilesDir(),"jk-supertonic3-v1");
        File marker=new File(root,".ready");
        boolean complete=marker.isFile();
        for(String file:SUPER_FILES)complete=complete&&new File(root,file).length()>0;
        if(complete)return root;
        if(!root.isDirectory()&&!root.mkdirs())throw new IllegalStateException("No se pudo preparar voz");
        AssetManager assets=context.getAssets();
        for(String file:SUPER_FILES){
            if(cancelled.get())return root;
            copyAsset(assets,SUPER_ASSETS+"/"+file,new File(root,file),cancelled);
        }
        if(!cancelled.get())try(FileOutputStream out=new FileOutputStream(marker)){out.write(1);}
        return root;
    }
    private static File prepareFiles(Context context,AtomicBoolean cancelled)throws Exception{
        File root=new File(context.getNoBackupFilesDir(),"jk-piper-ald-v1");
        File marker=new File(root,".ready");
        if(marker.isFile()&&new File(root,MODEL).length()>10000000&&
            new File(root,"espeak-ng-data/phondata").isFile())return root;
        if(!root.isDirectory()&&!root.mkdirs())throw new IllegalStateException("No se pudo preparar voz");
        AssetManager assets=context.getAssets();
        for(String name:new String[]{MODEL,"tokens.txt","espeak-ng-data"}){
            if(cancelled.get())return root;
            copyAsset(assets,ASSETS+"/"+name,new File(root,name),cancelled);
        }
        if(!cancelled.get()){
            if(new File(root,MODEL).length()<10000000)throw new IllegalStateException("Modelo incompleto");
            try(FileOutputStream out=new FileOutputStream(marker)){out.write(1);}
        }
        return root;
    }
    private static void copyAsset(AssetManager assets,String name,File target,AtomicBoolean cancelled)throws Exception{
        if(cancelled.get())return;
        String[] children=assets.list(name);
        if(children!=null&&children.length>0){
            if(!target.isDirectory()&&!target.mkdirs())throw new IllegalStateException("Directorio de voz");
            for(String child:children)copyAsset(assets,name+"/"+child,new File(target,child),cancelled);
            return;
        }
        File temp=new File(target.getParentFile(),target.getName()+".partial");
        try(InputStream in=assets.open(name);FileOutputStream out=new FileOutputStream(temp)){
            byte[] buffer=new byte[65536];int n;
            while(!cancelled.get()&&(n=in.read(buffer))!=-1)out.write(buffer,0,n);
        }
        if(cancelled.get()){temp.delete();return;}
        if(target.exists()&&!target.delete())throw new IllegalStateException("Archivo de voz");
        if(!temp.renameTo(target))throw new IllegalStateException("Archivo de voz incompleto");
    }
}

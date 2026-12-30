package com.kalheb.thetime;
import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;

@CapacitorPlugin(name = "JKEngine")
public class JKEnginePlugin extends Plugin {
    private static boolean nativeAvailable = false;
    private static String nativeError = null;
    private static final AtomicLong REQUESTS = new AtomicLong();
    private final AtomicLong activeRequest = new AtomicLong();
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    static {
        try { System.loadLibrary("jk_engine"); nativeAvailable = true; }
        catch (LinkageError | SecurityException e) { nativeError = e.toString(); }
    }
    private static native String nativeSystemInfo();
    private static native byte[] nativeGenerate(String modelPath, byte[] prompt, int maxTokens, long requestId, int[] meta, byte[] grammar);
    private static native void nativeCancel(long requestId);
    private static native void nativeUnload();
    private File candidate() {return new File(getContext().getFilesDir(),"jk/model-qwen35.gguf");}
    private File modelFile() {
        return candidate().isFile() ? candidate() : new File(getContext().getFilesDir(),"jk/model.gguf");
    }
    private String modelProfile(File model) {return model.equals(candidate())?"qwen35":"legacy";}

    // THE_TIME_FINAL_APK: prepare a bundled model only on the existing serial worker.
    @PluginMethod public void getStatus(PluginCall call) {
        if (modelFile().isFile()) { resolveStatus(call, null); return; }
        worker.execute(() -> {
            String importError=null;
            try { JKBundledModel.installIfMissing(getContext()); }
            catch (Exception e) { importError=e.getMessage()==null?"No se pudo preparar el modelo incluido.":e.getMessage(); }
            resolveStatus(call, importError);
        });
    }
    private void resolveStatus(PluginCall call, String importError) {
        ActivityManager manager=(ActivityManager)getContext().getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo memory=new ActivityManager.MemoryInfo();
        manager.getMemoryInfo(memory);
        JSArray architectures=new JSArray();
        for(String abi:Build.SUPPORTED_ABIS)architectures.put(abi);
        File model=modelFile();
        JSObject result=new JSObject();
        result.put("bridgeReady",true);
        result.put("engineReady",false);
        result.put("modelReady",JKBundledModel.isValid(model));
        if(importError!=null)result.put("modelImportError",importError);
        else if(model.isFile()&&!JKBundledModel.isValid(model))
            result.put("modelImportError","El modelo existente no tiene una cabecera GGUF válida o está incompleto.");
        result.put("modelProfile",modelProfile(model));
        result.put("modelSizeBytes",model.length());
        result.put("androidVersion",Build.VERSION.RELEASE);
        result.put("architectures",architectures);
        result.put("totalRamMB",memory.totalMem/(1024*1024));
        result.put("availableRamMB",memory.availMem/(1024*1024));
        if(nativeAvailable){
            try{result.put("systemInfo",nativeSystemInfo());result.put("engineReady",true);}
            catch(LinkageError|RuntimeException e){result.put("nativeError",e.toString());}
        }else result.put("nativeError",nativeError);
        call.resolve(result);
    }
    @PluginMethod public void generate(PluginCall call){
        String prompt=call.getString("prompt");
        final String grammar=call.getString("grammar","");
        if(grammar.length()>16000){call.reject("Esquema demasiado largo");return;}
        Integer requested=call.getInt("maxTokens");
        int maxTokens=requested==null?80:Math.max(1,Math.min(256,requested));
        if(!nativeAvailable){call.reject("El motor nativo no está disponible");return;}
        if(prompt==null||prompt.trim().isEmpty()||prompt.length()>16000){call.reject("Pregunta vacía o demasiado larga");return;}
        final File model=modelFile();
        if(!JKBundledModel.isValid(model)){call.reject("El modelo local de JK falta o no es válido");return;}
        if(!modelProfile(model).equals(call.getString("modelProfile","legacy"))){
            call.reject("El modelo cambió. Abre de nuevo el asistente.");return;
        }
        final long id=REQUESTS.incrementAndGet();
        if(!activeRequest.compareAndSet(0,id)){call.reject("Ya hay una respuesta en curso");return;}
        worker.execute(()->{
            long started=SystemClock.elapsedRealtime();
            try{
                int[] meta=new int[2];
                byte[] response=nativeGenerate(model.getAbsolutePath(),prompt.getBytes(StandardCharsets.UTF_8),maxTokens,id,meta,grammar.getBytes(StandardCharsets.UTF_8));
                if(meta[1]==2){
                    JSObject result=new JSObject();result.put("cancelled",true);call.resolve(result);return;
                }
                if(response==null){call.reject("JK no pudo generar una respuesta");return;}
                JSObject result=new JSObject();
                result.put("text",new String(response,StandardCharsets.UTF_8));
                result.put("elapsedMs",SystemClock.elapsedRealtime()-started);
                result.put("generatedTokens",meta[0]);
                result.put("finishReason",meta[1]==1?"limit":"eog");
                result.put("modelProfile",modelProfile(model));
                call.resolve(result);
            }catch(Exception|LinkageError e){call.reject(e.getMessage()!=null?e.getMessage():e.toString());}
            finally{activeRequest.compareAndSet(id,0);}
        });
    }
    @PluginMethod public void cancelGeneration(PluginCall call){
        try{
            long id=activeRequest.get();
            if(nativeAvailable&&id!=0)nativeCancel(id);
            call.resolve();
        }catch(LinkageError|RuntimeException e){call.reject(e.toString());}
    }
    @PluginMethod public void release(PluginCall call){
        worker.execute(()->{
            try{if(nativeAvailable)nativeUnload();call.resolve();}
            catch(Exception|LinkageError e){call.reject(e.getMessage());}
        });
    }
}

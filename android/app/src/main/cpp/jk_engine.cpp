#include <jni.h>
#include <android/log.h>
#include <mutex>
#include <atomic>
#include <memory>
#include <string>
#include <vector>
#include <algorithm>
#include <stdexcept>
#include <chrono>
#include "llama.h"

static std::once_flag backendFlag;
static std::mutex engineMutex;
static llama_model* currentModel = nullptr;
static std::string currentPath;
static std::atomic<jlong> cancelledThrough{0};
static bool cancelled(jlong id) { return cancelledThrough.load(std::memory_order_relaxed)>=id; }
static void resultMeta(JNIEnv* env,jintArray meta,int count,int reason){
    jint values[2]={static_cast<jint>(count),static_cast<jint>(reason)};
    if(meta && env->GetArrayLength(meta)>=2)env->SetIntArrayRegion(meta,0,2,values);
}
extern "C" JNIEXPORT void JNICALL Java_com_kalheb_thetime_JKEnginePlugin_nativeCancel(JNIEnv*,jclass,jlong id) {
    auto old=cancelledThrough.load(std::memory_order_relaxed);
    while(old<id&&!cancelledThrough.compare_exchange_weak(old,id,std::memory_order_relaxed)){}
}
using Clock = std::chrono::steady_clock;
static long long ms(Clock::time_point start) {
    return std::chrono::duration_cast<std::chrono::milliseconds>(Clock::now()-start).count();
}
static void initializeBackend() {
    std::call_once(backendFlag, [](){ llama_backend_init(); });
}
static void loadModel(const std::string& path) {
    if (currentModel && currentPath == path) return;
    if (currentModel) {
        llama_model_free(currentModel);
        currentModel = nullptr;
        currentPath.clear();
    }
    auto params = llama_model_default_params();
    params.n_gpu_layers = 0;
    currentModel = llama_model_load_from_file(path.c_str(), params);
    if (!currentModel) throw std::runtime_error("No se pudo cargar el modelo GGUF");
    currentPath = path;
}
static void prepareBatch(llama_batch_ext* batch, const llama_token* tokens, int count, int position) {
    llama_batch_ext_clear(batch);
    for (int i=0;i<count;i++) {
        int index=llama_batch_ext_add_token(batch,0,tokens[i]);
        llama_pos pos=position+i;
        llama_batch_ext_set_pos(batch,index,&pos);
    }
    llama_batch_ext_set_output_logits(batch,count-1,true);
}
extern "C" JNIEXPORT jstring JNICALL Java_com_kalheb_thetime_JKEnginePlugin_nativeSystemInfo(JNIEnv* env,jclass) {
    initializeBackend();
    const char* info=llama_print_system_info();
    return env->NewStringUTF(info?info:"Motor nativo disponible");
}
extern "C" JNIEXPORT jbyteArray JNICALL Java_com_kalheb_thetime_JKEnginePlugin_nativeGenerate(
    JNIEnv* env,jclass,jstring modelPath,jbyteArray promptBytes,jint maxTokens,jlong requestId,jintArray meta,jbyteArray grammarBytes) {
    std::lock_guard<std::mutex> lock(engineMutex);
    try {
        auto start=Clock::now();
        if(cancelled(requestId)){resultMeta(env,meta,0,2);return nullptr;}
        initializeBackend();
        const char* pathChars=env->GetStringUTFChars(modelPath,nullptr);
        if(!pathChars)return nullptr;
        std::string path(pathChars);
        env->ReleaseStringUTFChars(modelPath,pathChars);
        loadModel(path);
        auto loadMs=ms(start);
        if(cancelled(requestId)){resultMeta(env,meta,0,2);return nullptr;}
        int length=env->GetArrayLength(promptBytes);
        std::string prompt(length,'\0');
        env->GetByteArrayRegion(promptBytes,0,length,reinterpret_cast<jbyte*>(prompt.data()));
        if(env->ExceptionCheck())return nullptr;
        const llama_vocab* vocab=llama_model_get_vocab(currentModel);
        int count=-llama_tokenize(vocab,prompt.c_str(),prompt.size(),nullptr,0,true,true);
        if(count<=0)throw std::runtime_error("Prompt invalido");
        int limit=std::clamp(static_cast<int>(maxTokens),1,256);
        if(count+limit>2048)throw std::runtime_error("Conversacion demasiado larga");
        std::vector<llama_token> tokens(count);
        int actualCount=llama_tokenize(vocab,prompt.c_str(),prompt.size(),tokens.data(),tokens.size(),true,true);
        if(actualCount<=0)throw std::runtime_error("Error al procesar el texto");
        auto params=llama_context_default_params();
        // Evita reservar el contexto completo en preguntas cortas.
        const int contextSize=std::min(2048,std::max(512,((actualCount+limit+255)/256)*256));
        params.n_ctx=contextSize;
        params.n_batch=256;
        params.n_ubatch=128;
        // Cuatro hilos mantienen el ajuste ya probado en el T760.
        params.n_threads=4;
        params.n_threads_batch=4;
        std::unique_ptr<llama_context,decltype(&llama_free)> ctx(llama_init_from_model(currentModel,params),llama_free);
        if(!ctx)throw std::runtime_error("No se pudo crear el contexto");
        std::unique_ptr<llama_batch_ext,decltype(&llama_batch_ext_free)> batch(llama_batch_ext_init(ctx.get()),llama_batch_ext_free);
        if(!batch)throw std::runtime_error("Error de memoria");
        std::unique_ptr<llama_sampler,decltype(&llama_sampler_free)> sampler(
            llama_sampler_chain_init(llama_sampler_chain_default_params()),llama_sampler_free);
        if(!sampler)throw std::runtime_error("No se pudo iniciar el generador");
        int grammarLength=grammarBytes?env->GetArrayLength(grammarBytes):0;
        if(grammarLength>0){
            std::string grammar(grammarLength,'\0');
            env->GetByteArrayRegion(grammarBytes,0,grammarLength,reinterpret_cast<jbyte*>(grammar.data()));
            if(env->ExceptionCheck())return nullptr;
            auto* constraint=llama_sampler_init_grammar(vocab,grammar.c_str(),"root");
            if(!constraint)throw std::runtime_error("No se pudo iniciar el esquema de herramientas");
            llama_sampler_chain_add(sampler.get(),constraint);
            llama_sampler_chain_add(sampler.get(),llama_sampler_init_greedy());
        }else{
            llama_sampler_chain_add(sampler.get(),llama_sampler_init_top_k(40));
            llama_sampler_chain_add(sampler.get(),llama_sampler_init_top_p(0.9f,1));
            llama_sampler_chain_add(sampler.get(),llama_sampler_init_temp(0.65f));
            auto seed=static_cast<uint32_t>(Clock::now().time_since_epoch().count());
            llama_sampler_chain_add(sampler.get(),llama_sampler_init_dist(seed));
        }
        int position=0;
        auto prefill=Clock::now();
        while(position<actualCount) {
            if(cancelled(requestId)){resultMeta(env,meta,0,2);return nullptr;}
            int size=std::min(128,actualCount-position);
            prepareBatch(batch.get(),tokens.data()+position,size,position);
            if(llama_process(ctx.get(),LLAMA_PROCESS_TYPE_DECODE,batch.get())!=0)
                throw std::runtime_error("Error al procesar la pregunta");
            position+=size;
        }
        auto prefillMs=ms(prefill);
        std::string response;
        std::vector<char> piece(256);
        int generated=0;
        int reason=1; // 0=eog, 1=limite, 2=cancelado
        long long firstMs=-1;
        for(int i=0;i<limit;i++){
            if(cancelled(requestId)){reason=2;break;}
            llama_token token=llama_sampler_sample(sampler.get(),ctx.get(),-1);
            if(llama_vocab_is_eog(vocab,token)){reason=0;break;}
            if(firstMs<0)firstMs=ms(start);
            generated++;
            int n=llama_token_to_piece(vocab,token,piece.data(),piece.size(),0,false);
            if(n<0){piece.resize(-n);n=llama_token_to_piece(vocab,token,piece.data(),piece.size(),0,false);}
            if(n>0)response.append(piece.data(),n);
            if(i+1>=limit||position>=contextSize)break;
            prepareBatch(batch.get(),&token,1,position);
            if(llama_process(ctx.get(),LLAMA_PROCESS_TYPE_DECODE,batch.get())!=0)
                throw std::runtime_error("Error generando respuesta");
            position++;
        }
        if(cancelled(requestId))reason=2;
        resultMeta(env,meta,generated,reason);
        // Solo tiempos y tamaños: nunca registra preguntas, respuestas ni datos personales.
        __android_log_print(ANDROID_LOG_INFO,"JKEnginePerf",
            "load_ms=%lld prefill_ms=%lld first_token_ms=%lld total_ms=%lld prompt_tokens=%d output_tokens=%d ctx=%d stop=%d",
            loadMs,prefillMs,firstMs,ms(start),actualCount,generated,contextSize,reason);
        if(reason==2)return nullptr;
        jbyteArray result=env->NewByteArray(static_cast<jsize>(response.size()));
        if(result)env->SetByteArrayRegion(result,0,response.size(),reinterpret_cast<const jbyte*>(response.data()));
        return result;
    }catch(const std::exception& error){
        jclass exception=env->FindClass("java/lang/RuntimeException");
        if(exception)env->ThrowNew(exception,error.what());
        return nullptr;
    }
}
extern "C" JNIEXPORT void JNICALL Java_com_kalheb_thetime_JKEnginePlugin_nativeUnload(JNIEnv*,jclass){
    std::lock_guard<std::mutex> lock(engineMutex);
    if(currentModel){llama_model_free(currentModel);currentModel=nullptr;currentPath.clear();}
}

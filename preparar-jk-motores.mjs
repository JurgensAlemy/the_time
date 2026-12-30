import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=process.cwd();
const app=path.join(root,'android','app');
const gradle=path.join(app,'build.gradle');
const mode=process.argv[2];
const pkg='com.kalheb.thetime';
const adb=process.env.LOCALAPPDATA?path.join(process.env.LOCALAPPDATA,'Android','Sdk','platform-tools','adb.exe'):'adb';
const cache=path.join(root,'jk-models');
const candidate='files/jk/model-qwen35.gguf';
const modelHash='0bfe35afc9f05b7fac3fa04925e051ac7939a42a8a17ea11afc99701bea826cc';
const modelFilename='Qwen3.5-2B-Q4_K_M.gguf';
const modelURL='https://huggingface.co/lmstudio-community/Qwen3.5-2B-GGUF/resolve/main/'+modelFilename;
const aarName='sherpa-onnx-static-link-onnxruntime-1.13.2.aar';
const asrURL='https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-es-kroko-2025-08-06/resolve/20cf7a4921613397841d31168796cade5b866585/';
function fail(s){throw Error(s);}
function run(exe,args,options={}){
  const r=spawnSync(exe,args,{encoding:'utf8',stdio:'inherit',...options});
  if(r.error||r.status!==0)fail(r.error?.message||'Falló '+exe+' (código '+r.status+')'+(r.stderr?' '+r.stderr:''));
  return (r.stdout||'').trim();
}
function capture(args){return run(adb,args,{stdio:['ignore','pipe','pipe']});}
function shell(command){return capture(['shell',command]);}
function digest(file){
  return new Promise((resolve,reject)=>{const h=crypto.createHash('sha256');const stream=fs.createReadStream(file);stream.on('error',reject);stream.on('data',b=>h.update(b));stream.on('end',()=>resolve(h.digest('hex')));});
}
async function isValid(file,hash){
  if(!fs.existsSync(file))return false;
  if(hash)return (await digest(file))===hash;
  // Archivo de tokens en una revisión fija; no se dispone de SHA publicado.
  const t=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  return t.length>20&&t.every(row=>/\s+\d+$/.test(row.trim()));
}
async function download(url,dest,hash){
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  if(await isValid(dest,hash)){console.log('Verificado:',path.basename(dest));return;}
  if(fs.existsSync(dest))fail('Existe un archivo no válido: '+dest+'. Renómbralo antes de reintentar.');
  const part=dest+'.part';
  console.log('Descargando:',path.basename(dest));
  run(process.platform==='win32'?'curl.exe':'curl',['--fail','--location','--retry','3','--output',part,url]);
  if(!await isValid(part,hash))fail('Integridad no válida: '+part);
  fs.renameSync(part,dest);
  console.log('Listo:',path.basename(dest));
}
function checkRoot(){
  if(!fs.existsSync(gradle)||!fs.existsSync(path.join(root,'package.json')))fail('Ejecuta desde la raíz de TheTime.');
}
function oneDevice(){
  const lines=capture(['devices']).split(/\r?\n/).slice(1).filter(x=>x.trim());
  if(lines.length!==1||!lines[0].endsWith('\tdevice'))fail('Debe aparecer un solo celular conectado como device. Ejecuta adb devices.');
  console.log('ADB inalámbrico o directo: dispositivo listo.');
}
function existsRemote(file){try{shell('run-as '+pkg+' test -f '+file);return true;}catch{return false;}}
function remoteHash(file){return shell('run-as '+pkg+' sha256sum '+file).split(/\s+/)[0];}
function updateGradle(){
  let s=fs.readFileSync(gradle,'utf8');
  const original=s;
  const dependency="implementation files('libs/"+aarName+"')";
  if(!s.includes(dependency)){
    const marker="implementation fileTree(include: ['*.jar'], dir: 'libs')";
    if(!s.includes(marker))fail('build.gradle cambió. No lo modifiqué; envíame ese archivo.');
    s=s.replace(marker,marker+'\n    '+dependency);
  }
  if(!s.includes("noCompress 'onnx'")){
    if(!/aaptOptions\s*\{/.test(s))fail('No encontré aaptOptions. Envíame build.gradle.');
    s=s.replace(/aaptOptions\s*\{/,"aaptOptions {\n             noCompress 'onnx'");
  }
  // La AAR puede distribuir también libc++_shared. Evita duplicidad al empaquetar.
  if(!s.includes('**/libc++_shared.so')){
    if(!/android\s*\{/.test(s))fail('No encontré el bloque android.');
    s=s.replace(/android\s*\{/,"android {\n    packagingOptions {\n        jniLibs {\n            pickFirsts += ['**/libc++_shared.so']\n        }\n    }");
  }
  if(s!==original){
    if(!fs.existsSync(gradle+'.antes-jk-motores'))fs.copyFileSync(gradle,gradle+'.antes-jk-motores');
    fs.writeFileSync(gradle,s,'utf8');
  }
  const proguard=path.join(app,'proguard-rules.pro');
  if(fs.existsSync(proguard)){
    const old=fs.readFileSync(proguard,'utf8');
    const keep='-keep class com.k2fsa.sherpa.onnx.** { *; }';
    if(!old.includes(keep))fs.appendFileSync(proguard,'\n'+keep+'\n');
  }
}
async function voice(){
  const assets=path.join(app,'src','main','assets','jk-asr','es');
  const aarURL='https://huggingface.co/csukuangfj2/sherpa-onnx-libs/resolve/840b1d7e7e595c30a93b3e6cff41a91a8ad15ef0/android/aar/1.13.2/'+aarName;
  await download(aarURL,path.join(app,'libs',aarName),'a023f0ad64fffed2472cc08a7ef74fbec0af673cae044fc1204df66e67d4ada7');
  for(const [file,hash] of [
    ['encoder.onnx','2d9f5ef87d1a5257f8a6687e21501c56f3aa2fcbfcfab9364dcc4ce4e06ae81b'],
    ['decoder.onnx','d4ce176b94b25f7acc88717bc3f704fcf5d6e131aaac2e0cabab3885541181ee'],
    ['joiner.onnx','dae35df88d676e320fcdb99217328e66dcf722bf11b0f2459e14ddb5b982ded5'],
    ['tokens.txt',null]
  ])await download(asrURL+file,path.join(assets,file),hash);
  updateGradle();
  fs.writeFileSync(path.join(assets,'ATTRIBUTION.txt'),'Model: Kroko Spanish streaming Zipformer (CC BY-SA 4.0), Kroko / sherpa-onnx conversion.\n'+asrURL+'\nRuntime: sherpa-onnx (Apache-2.0). https://github.com/k2-fsa/sherpa-onnx\n');
  console.log('VOZ LISTA. Compila, sincroniza e instala el APK.');
}
async function model(){
  const arch=path.join(root,'android','third_party','llama.cpp','src','llama-arch.cpp');
  if(!fs.existsSync(arch)||!/(qwen35|qwen3_5|qwen3\.5)/i.test(fs.readFileSync(arch,'utf8')))
    fail('La versión local de llama.cpp no declara Qwen3.5. No se instaló nada. Envíame el resultado de git -C android/third_party/llama.cpp log -1 --oneline.');
  oneDevice();
  if(!existsRemote('files/jk/model.gguf'))fail('No localicé el GGUF anterior en la app debug. No se modificó nada.');
  if(existsRemote(candidate)){
    if(remoteHash(candidate)===modelHash){console.log('El candidato ya está instalado y verificado.');return;}
    fail('Ya existe otro archivo candidato; no lo sobrescribí.');
  }
  const local=path.join(cache,modelFilename);
  await download(modelURL,local,modelHash);
  // Revalida después de la descarga (la conexión pudo cambiar).
  oneDevice();
  shell('am force-stop '+pkg);
  const info=shell('cat /proc/meminfo');
  const available=Number(info.match(/MemAvailable:\s+(\d+)/)?.[1]||0);
  console.log('RAM disponible (kB):',available);
  if(available<2000000)fail('RAM disponible insuficiente para probar 2B con margen. Cierra otras apps y vuelve a ejecutar; el modelo anterior sigue intacto.');
  shell('run-as '+pkg+' mkdir -p files/jk');
  const part=candidate+'.part';
  const fd=fs.openSync(local,'r');
  try{
    console.log('Copiando 1.27 GB por ADB. Mantén el Wi-Fi activo...');
    run(adb,['exec-in',"run-as "+pkg+" sh -c 'cat > "+part+"'"],{stdio:[fd,'inherit','inherit']});
  }finally{fs.closeSync(fd);}
  if(remoteHash(part)!==modelHash)fail('Hash del celular no coincide. No activé el candidato; se mantiene el original.');
  shell('run-as '+pkg+' mv '+part+' '+candidate);
  console.log('QWEN3.5 ACTIVO. Abre The Time y verifica el nombre del modelo.');
}
function rollback(){
  oneDevice();
  shell('am force-stop '+pkg);
  if(!existsRemote('files/jk/model.gguf'))fail('No encontré el original. No se modificó nada.');
  if(!existsRemote(candidate)){console.log('El modelo anterior ya está seleccionado.');return;}
  if(existsRemote(candidate+'.disabled'))fail('Ya existe un candidato desactivado. No se sobrescribió.');
  shell('run-as '+pkg+' mv '+candidate+' '+candidate+'.disabled');
  console.log('Modelo anterior restaurado. No se borró el candidato ni los datos.');
}
try{
  checkRoot();
  if(mode==='voz')await voice();
  else if(mode==='modelo')await model();
  else if(mode==='volver')rollback();
  else fail('Uso: node preparar-jk-motores.mjs voz | modelo | volver');
}catch(error){console.error('\nERROR:',error.message);process.exitCode=1;}

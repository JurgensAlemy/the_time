/* Development-only download of the pinned, Apache-2.0 Zipformer English ASR model.
   No downloads are performed when the Android app runs. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {Readable,Transform} from 'node:stream';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dir=path.join(root,'android/app/src/main/assets/jk-asr/en');
const model='https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-2023-06-26';
const revision='672fbf1b30579d6585301139bb363f42a0ad4a24';
const prefix='encoder-epoch-99-avg-1-chunk-16-left-128';
const files=[
 ['encoder.onnx',prefix+'.int8.onnx','563fde436d16cf7607cf408cd6b30909819d03162652ef389c2450ced3f45ac1',80000000],
 ['decoder.onnx','decoder-epoch-99-avg-1-chunk-16-left-128.onnx','7bf787f90b194b307e5a4ad6a34fadb4e748304c35f78a8d66358a05b13ee6ef',3000000],
 ['joiner.onnx','joiner-epoch-99-avg-1-chunk-16-left-128.int8.onnx','d944208d660d67c8d72cd2acaeac971fa5ceb8c80e76c1968148846fedd6e297',500000],
 ['tokens.txt','tokens.txt',null,15000],
];
function verify(f,entry){
 if(!fs.existsSync(f)||!fs.statSync(f).isFile()||fs.statSync(f).size===0||fs.statSync(f).size>entry[3])return false;
 const data=fs.readFileSync(f);
 if(entry[2])return createHash('sha256').update(data).digest('hex')===entry[2];
 const rows=data.toString('utf8').trim().split(/\r?\n/);
 return rows.length===502&&rows[0]==='<blk> 0'&&rows[1]==='<sos/eos> 1'&&rows.every((line,i)=>line.endsWith(' '+i));
}
async function download(url,dest,limit){
 const response=await fetch(url,{signal:AbortSignal.timeout(300000),headers:{'User-Agent':'TheTime-model-setup/1.0'}});
 if(!response.ok||!response.body)throw new Error('HTTP '+response.status+' · '+url);
 let size=0;
 const cap=new Transform({transform(chunk,enc,cb){size+=chunk.length;if(size>limit)return cb(new Error('El archivo supera el tamaño previsto.'));cb(null,chunk);}});
 await pipeline(Readable.fromWeb(response.body),cap,fs.createWriteStream(dest,{flags:'wx'}));
}
async function main(){
 if(JSON.parse(fs.readFileSync(path.join(root,'capacitor.config.json'),'utf8')).appId!=='com.kalheb.thetime')throw new Error('Proyecto TheTime no detectado.');
 const spanish=path.join(dir,'..','es');
 for(const name of ['encoder.onnx','decoder.onnx','joiner.onnx','tokens.txt'])if(!fs.existsSync(path.join(spanish,name)))throw new Error('Falta el recurso español '+name+'. Recupera primero tus modelos anteriores; no se modificó nada.');
 const check=process.argv.includes('--check');
 if(!check)fs.mkdirSync(dir,{recursive:true});
 for(const entry of files){
  const [name,remote]=entry, target=path.join(dir,name);
  if(verify(target,entry)){console.log('OK',name);continue;}
  if(check)throw new Error('Falta o no es válido '+name);
  if(fs.existsSync(target))throw new Error('No se sobrescribirá un archivo existente inválido: '+target);
  const temp=target+'.'+process.pid+'.part';
  try{
   console.log('Descargando '+remote+'…');
   await download(model+'/resolve/'+revision+'/'+remote,target+'.'+process.pid+'.part',entry[3]);
   if(!verify(temp,entry))throw new Error('No coincide la verificación de '+name);
   fs.renameSync(temp,target);console.log('OK',name);
  }finally{fs.rmSync(temp,{force:true});}
 }
 const license=path.join(dir,'LICENSE.txt');
 if(!check&&!fs.existsSync(license)){
  const temp=license+'.'+process.pid+'.part';
  try{await download('https://www.apache.org/licenses/LICENSE-2.0.txt',temp,40000);
   if(!fs.readFileSync(temp,'utf8').includes('Apache License'))throw new Error('No se recibió la licencia.');
   fs.renameSync(temp,license);
  }finally{fs.rmSync(temp,{force:true});}
 }
 if(!fs.existsSync(license)||!fs.readFileSync(license,'utf8').includes('Apache License'))throw new Error('Falta la licencia del modelo.');
 if(!check)fs.writeFileSync(path.join(dir,'MODEL-SOURCE.txt'),[
  'Sherpa-ONNX streaming Zipformer English, converted from an icefall LibriSpeech model.',
  'Source: '+model,'Revision: '+revision,'License: Apache-2.0',
  'Files renamed to encoder.onnx, decoder.onnx, joiner.onnx and tokens.txt for The Time.',
  'Original model: https://huggingface.co/Zengwei/icefall-asr-librispeech-streaming-zipformer-2023-05-17',
  ...files.map(e=>e[0]+' <- '+e[1]+' '+(e[2]||'(indexed token vocabulary)'))
 ].join('\n')+'\n');
 console.log('MODELO INGLÉS VERIFICADO. El español permanece sin cambios.');
}
main().catch(err=>{console.error('ERROR:',err.message);process.exitCode=1;});

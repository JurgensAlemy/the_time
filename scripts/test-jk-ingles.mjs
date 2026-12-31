import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function load(relative,stubs){
 const context=vm.createContext({console,setTimeout,clearTimeout});
 const mod=new vm.SourceTextModule(await fs.readFile(path.join(root,relative),'utf8'),{context});
 await mod.link(spec=>{
   const values=stubs[spec];
   if(!values)throw Error('Falta mock para '+spec);
   return new vm.SyntheticModule(Object.keys(values),function(){for(const [key,val] of Object.entries(values))this.setExport(key,val);},{context});
 });
 await mod.evaluate();return mod.namespace;
}
test('Bridge voice selects English, preserves Spanish default, cleans math in language',async()=>{
 const calls=[];
 const api={
   getStatus:x=>{calls.push(['status',x.language]);return {deviceRecognitionAvailable:true};},
   listen:x=>{calls.push(['listen',x.language,x.backend]);return {text:'HELLO'};},
   speak:x=>{calls.push(['speak',x.language,x.text,x.voiceId]);return {};},
   prepareVoice:x=>{calls.push(['prepare',x.language]);return {ready:true};}
 };
 const m=await load('src/services/jkVoiceService.js',{'@capacitor/core':{Capacitor:{getPlatform:()=> 'android'},registerPlugin:()=>api}});
 await m.getJKVoiceStatus();
 await m.getJKVoiceStatus('en');
 await m.listenJKOffline(null,null,null,'auto','en');
 await m.speakJKOffline('2 * 5 https://example.com',{language:'en',voiceId:'supertonic-es-8'});
 await m.prepareJKVoice('Hello',{language:'en'});
 assert.deepEqual(calls,[['status','es'],['status','en'],['listen','en','auto'],['speak','en','2 times 5 link','supertonic-es-8'],['prepare','en']]);
});
test('English chat is isolated from app actions and private inputs',async()=>{
 const saved=[],prompts=[];
 const engine={getStatus:async()=>({engineReady:true,modelReady:true,modelProfile:'qwen35'}),generate:async({prompt})=>{prompts.push(prompt);return {text:'Hello! Good to see you.'};}};
 const stubs={
  './jkStructuredService':{capabilityQuestion:()=>false,JK_CAPABILITY_GUIDE:''},
  './jkRuntimeService':{hasExplicitAppReference:()=>false},
  './jkTopicService':{buildTopicFrame:()=>null,topicPrompt:()=>'',groundedTopicReply:()=>''},
  './jkActionParser':{isJKAppRequest:()=>false,normalized:x=>x.toLowerCase()},
  './jkConversation':{likelyAppOrder:()=>false,quickJKConversation:()=>''},
  '@capacitor/core':{Capacitor:{getPlatform:()=> 'android'},registerPlugin:()=>engine},
  './jkMemoryService':{
    cleanJKText:(x,n=1500)=>String(x??'').trim().slice(0,n),
    getJKState:async()=>({preferences:{name:'JK',personality:'cercano'},messages:[{role:'user',content:'ES_PRIVATE',scope:'chat'}]}),
    getJKProfileContext:async()=>({}),selectJKMemories:()=>'',saveJKUserMessage:()=>{throw Error('Spanish path used');},
    saveJKAssistantMessage:()=>{throw Error('Spanish path used');},saveJKEnglishMessage:async(role,text)=>saved.push([role,text])
  }
 };
 const m=await load('src/services/jkEngineService.js',stubs);
 const detach=m.attachJKView();
 const reply=await m.sendJKEnglishMessage('Hello');
 assert.equal(reply.text,'Hello! Good to see you.');
 assert.equal(prompts.length,1);
 assert.ok(prompts[0].includes('Reply in English'));
 assert.ok(!prompts[0].includes('ES_PRIVATE'));
 assert.ok((await m.sendJKEnglishMessage('Delete my notes')).text.includes('not changed'));
 assert.equal(prompts.length,1);
 const before=saved.length;
 assert.ok((await m.sendJKEnglishMessage('My password is secret')).private);
 assert.equal(saved.length,before);
 // Keep view attached so that the delayed native release does not run in this mock.
 assert.equal(typeof detach,'function');
});

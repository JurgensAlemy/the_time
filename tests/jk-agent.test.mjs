// Pruebas de contratos y despacho. El entorno nativo y Dexie/Supabase no se
// simulan como si fueran el teléfono: los adaptadores siguientes son dobles.
import {registerHooks} from 'node:module';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {resolve as pathResolve} from 'node:path';

const fixture={profile:{name:'Kalheb',hasSpecialPerson:true,specialSectionEnabled:true,specialPersonName:'Dalia',studiesEnabled:true},cycle:{id:1,name:'2027-1',active:true},courses:[{id:2,name:'Programación',cycleId:1}],moments:[],wishes:[],notes:[],events:[],academicTasks:[],schedules:[],shared:[],sharedWish:[],log:[]};
globalThis.fixtureJK=fixture;
const stub={
 database:'export const db=globalThis.fixtureJK.db;',
 profileService:'export const getProfile=async()=>globalThis.fixtureJK.profile;',
 noteService:'export const getNotes=async()=>globalThis.fixtureJK.notes;',
 eventService:'export const getEvents=async()=>globalThis.fixtureJK.events;',
 momentService:'const f=globalThis.fixtureJK; export const getMoments=async()=>f.moments;export const createMoment=async v=>{f.log.push("moment.create");f.moments.push({id:1,...v});return 1};export const updateMoment=async(id,v)=>Object.assign(f.moments.find(x=>x.id===id),v);export const deleteMoment=async(id)=>{f.moments=f.moments.filter(x=>x.id!==id)};',
 wishService:'const f=globalThis.fixtureJK; export const getWishes=async()=>f.wishes;export const createWish=async v=>{f.wishes.push({id:1,...v,status:"pending"});return 1};export const updateWish=async(id,v)=>Object.assign(f.wishes.find(x=>x.id===id),v);export const completeWish=async id=>Object.assign(f.wishes.find(x=>x.id===id),{status:"completed"});export const reopenWish=async id=>Object.assign(f.wishes.find(x=>x.id===id),{status:"pending"});export const deleteWish=async(id)=>{f.wishes=f.wishes.filter(x=>x.id!==id)};',
 specialDateService:'export const getSpecialDates=async()=>[];export const createSpecialDate=async()=>1;export const updateSpecialDate=async()=>{};export const deleteSpecialDate=async()=>{};',
 letterService:'export const getLetters=async()=>[];export const createLetter=async()=>1;',
 universityService:'const f=globalThis.fixtureJK;export const getCycles=async()=>[f.cycle];export const getCoursesByCycle=async()=>f.courses;export const getSchedulesByCycle=async()=>f.schedules;',
 academicTaskService:'const f=globalThis.fixtureJK;export const getAcademicTasksByCycle=async()=>f.academicTasks;',
 scheduleService:'const f=globalThis.fixtureJK;export const createSchedule=async v=>{f.schedules.push({id:1,...v});return 1};',
 authService:'export const getAccountSession=async()=>({user:{id:"a"}});',
 coupleService:'export const getCoupleStatus=async()=>({linked:true,couple_id:"c"});',
 networkService:'export const isNetworkConnected=async()=>false;',
 sharedSpaceCacheService:'export const getCachedSharedMoments=async()=>({moments:globalThis.fixtureJK.shared});export const saveSharedCoupleState=async()=>{};',
 sharedSpaceService:'export const getSharedMoments=async()=>[];export const syncSharedMomentOperations=async()=>{};',
 sharedMomentOperationsService:'export const getOfflineMomentOperations=async()=>[];export const queueOfflineMoment=async v=>globalThis.fixtureJK.log.push(v);',
 sharedPlanOperationsService:'export const getLocalSharedPlanState=async c=>({items:c.kind==="wish"?globalThis.fixtureJK.sharedWish:[]});export const queueSharedPlanChange=async v=>globalThis.fixtureJK.log.push(v);export const syncSharedPlanOperations=async()=>{};',
 sharedPlanService:'export const getSharedPlans=async()=>[];',
 sharedLetterService:'export const getSharedLetters=async()=>[];',
 sharedLetterCacheService:'export const getLocalSharedLetters=async()=>[];export const saveSharedLetterDraft=async()=>1;export const queueSharedLetter=async()=>{};export const discardSharedLetter=async()=>{};export const syncSharedLetters=async()=>{};',
 jkEngineService:'export async function generateJKToolPlan(){throw Error("No native model in unit test")}',
};
fixture.db={moments:{get:async id=>fixture.moments.find(x=>x.id===id)},wishes:{get:async id=>fixture.wishes.find(x=>x.id===id)},schedules:{get:async id=>fixture.schedules.find(x=>x.id===id)},sharedCouples:{where:()=>({equals:()=>({toArray:async()=>[{accountId:'a',coupleId:'c',status:'active',partnerName:'Dalia'}]})})}};
registerHooks({resolve(specifier,context,next){
 if(context.parentURL?.includes('/services/')&&specifier.startsWith('./')){
    const key=specifier.replace(/^\.\//,'').replace(/\.js$/,'');
    if(Object.hasOwn(stub,key))return {url:'data:text/javascript,'+encodeURIComponent(stub[key]),shortCircuit:true};
    if(!specifier.endsWith('.js'))return next(specifier+'.js',context);
 }
 return next(specifier,context);
}});
const base=pathToFileURL(pathResolve('src/services/')).href+'/';
const {recognizeJKStructured}=await import(base+'jkStructuredService.js');
const {candidates,operationOptions,validatePlan,explicitFieldPlan,grammarFor,intentFor}=await import(base+'jkAgentCatalog.js');
const {prepareJKAgent,prepareAgentPlan,executeJKAgentDraft}=await import(base+'jkAgentService.js');
const {resolveContextualEdit}=await import(base+'jkRuntimeService.js');
const now=new Date(2026,11,28);
const {parseJKDate}=await import(base+'jkActionParser.js');
const today=()=>parseJKDate('hoy').value;const tomorrow=()=>parseJKDate('mañana').value;
let count=0;
const test=async(name,fn)=>{await fn();count++;console.log('OK',name)};
const structured=t=>recognizeJKStructured(t,{now})?.action?.draft;
await test('nota natural exacta',()=>{const d=structured('Mira, quiero que me crees una nota que se llame cocina y dentro de ella coloques arroz con pollo, puré y seco');assert.equal(d.title,'cocina');assert.equal(d.content,'arroz con pollo, puré y seco')});
await test('nota sin comas entre campos, tipo ASR sin de',()=>{const d=structured('Crea una nota con contenido pan, leche y huevos categoría trabajo título compras y tipo lista verificación');assert.equal(d.title,'compras');assert.equal(d.content,'pan\nleche\nhuevos');assert.equal(d.category,'work');assert.equal(d.type,'checklist')});
await test('variante de pronombre de ASR',()=>{const d=structured('Crea una nota que se llame cocina y dentro de ello con lo que es arroz con pollo, puré y seco');assert.equal(d.title,'cocina');assert.equal(d.content,'arroz con pollo, puré y seco')});
await test('agenda sin dos puntos',()=>{const d=structured('Crea una actividad con título exposición fecha mañana hora 10 de la mañana hora final 11 de la mañana categoría universidad y descripción llevar laptop');assert.equal(d.title,'exposición');assert.equal(d.date,'2026-12-29');assert.equal(d.time,'10:00');assert.equal(d.endTime,'11:00');assert.equal(d.description,'llevar laptop');assert.equal(d.category,'university')});
await test('nombre y alias de The Time',()=>{assert.equal(recognizeJKStructured('Quiero que ahora te llames JK').value,'JK');assert.match(recognizeJKStructured('¿Qué funciones puedes realizar dentro de That Time?').action.text,/Nuestro espacio/)});
await test('sin secuestro de conversación',()=>{for(const t of ['¿Me recomiendas viajar al Cusco?','¿Cómo se llama una película que pasa en un curso?','No quiero que borres la nota','Explícame cómo funciona una cámara'])assert.deepEqual(candidates(t),[])});
await test('plan restringido y sin campos extra',()=>{assert.throws(()=>validatePlan({tool:'note.delete',args:{selector:'compras'}},['note.create']));assert.throws(()=>validatePlan({tool:'note.create',args:{title:'x',id:'1'}},['note.create']));assert.throws(()=>validatePlan({tool:'note.create',args:{title:'x',category:'falsa'}},['note.create']));assert.match(grammarFor(['note.create']),/note\.create/)});
await test('recuerdo local: plan rápido y escritura solo tras confirmar',async()=>{const text='Crea un recuerdo en Mi espacio título viaje fecha mañana descripción juntos';const a=await prepareJKAgent(text,{modelReady:false});assert.equal(a.draft.resource,'moment');assert.equal(fixture.moments.length,0);assert.equal(a.draft.values.title,'viaje');assert.equal(a.draft.values.description,'juntos');assert.match(await executeJKAgentDraft(a.draft),/Guardé/);assert.equal(fixture.moments.length,1)});
await test('edición y verificación de versión',async()=>{const a=await prepareAgentPlan({tool:'moment.edit',args:{selector:'viaje',title:'aniversario'}},'Edita recuerdo viaje título aniversario',{tools:['moment.edit']});fixture.moments[0].description='cambio simultáneo';await assert.rejects(()=>executeJKAgentDraft(a.draft),/cambiado/);assert.equal(fixture.moments[0].title,'viaje')});
await test('Nuestro espacio: cola sin internet y sin confundir Mi espacio',async()=>{const a=await prepareJKAgent('Crea un deseo en Nuestro espacio título viajar categoría viaje descripción visitar Cusco',{modelReady:false});assert.equal(a.draft.resource,'sharedWish');assert.equal(a.draft.scope.accountId,'a');assert.equal(a.draft.scope.coupleId,'c');await executeJKAgentDraft(a.draft);assert.equal(fixture.wishes.length,0);assert.equal(fixture.log.at(-1).kind,'wish');assert.equal(fixture.log.at(-1).values.title,'viajar')});
await test('registro ajeno compartido rechazado',async()=>{fixture.shared.push({id:'x',author_id:'otra',title:'viaje'});await assert.rejects(()=>prepareAgentPlan({tool:'sharedMoment.delete',args:{selector:'viaje'}},'Elimina recuerdo viaje de Nuestro espacio',{tools:['sharedMoment.delete']}),/propios/)});
await test('horario: campos separados y curso real',async()=>{const a=await prepareJKAgent('Crea un horario de clase curso programación día lunes hora inicial 10 de la mañana hora final 11 de la mañana',{modelReady:false});assert.equal(a.draft.values.startTime,'10:00');assert.equal(a.draft.values.endTime,'11:00');assert.equal(a.draft.values.day,'lunes');await executeJKAgentDraft(a.draft);assert.equal(fixture.schedules[0].courseId,2)});
await test('PDF abre importación, no manipula archivo',async()=>{const a=await prepareJKAgent('Importa mi horario de clases del PDF',{modelReady:false});assert.equal(a.navigation.section,'import')});
await test('plan semántico inyectado: valida valores y no inventa texto',async()=>{const a=await prepareJKAgent('Crea un recuerdo llamado aventura para mañana',{modelReady:true,generate:async()=>({tool:'moment.create',args:{title:'aventura',date:'mañana'}})});assert.equal(a.draft.values.title,'aventura');const b=await prepareJKAgent('Crea un recuerdo llamado aventura para mañana',{modelReady:true,generate:async()=>({tool:'moment.create',args:{title:'inventado',date:'mañana'}})});assert.equal(b.draft,undefined);assert.match(b.text,/verificar/)});
await test('renombrar y mover una actividad conserva cambios conjuntos',()=>{const a=resolveContextualEdit('Me gustaría que la reunión pase a llamarse conferencia y que me la pases de las 4 a las 6 de la tarde, por favor',{target:'event',rows:[{id:1,title:'reunión',date:'2026-12-28',time:'16:00'}],scope:'event',now});assert.equal(a.changes.title,'conferencia');assert.equal(a.changes.time,'18:00')});

// Regresión física: transcripciones de las cinco rondas de Kalheb.
// Toda prueba siguiente exige ruta determinista, sin inferencia de Qwen.
let inferenceCalls=0;
const fast=async(text,opts={})=>prepareJKAgent(text,{scope:{allowApp:true},modelReady:true,generate:async()=>{inferenceCalls++;throw Error('La ruta rápida no debe invocar Qwen')},...opts});
await test('agenda: coma después del campo y hora e inicio',()=>{
 for(const h of ['hora de inicio, 10','hora e inicio 10','hora inicio 10']){
  const d=structured('Creo una actividad con título de exposición de prueba, fecha mañana, '+h+' de la mañana, hora final 11 de la mañana, categoría universidad y descripción llevar laptop');
  assert.equal(d.title,'exposición de prueba');assert.equal(d.time,'10:00');assert.equal(d.endTime,'11:00');assert.equal(d.description,'llevar laptop');assert.equal(d.category,'university');
 }
});
await test('curso con créditos pronunciados',async()=>{
 const a=await fast('Quiero que me crees un curso con nombre Laboratorio Auxiliar, docente Carlos, créditos tres y descripción curso de prueba');
 assert.equal(a.draft.values.name,'Laboratorio Auxiliar');assert.equal(a.draft.values.credits,'3');assert.equal(a.draft.values.teacher,'Carlos');assert.equal(a.draft.values.description,'curso de prueba');
 fixture.courses.push({id:3,name:'Laboratorio Auxiliar',cycleId:1});
});
await test('aula pronunciada como número',async()=>{
 const a=await fast('Quiero agregar un horario de clase del curso Laboratorio Auxiliar, día sábado, hora inicial 8 de la mañana, hora final 9 de la mañana y aula trescientos cinco');
 assert.equal(a.draft.values.startTime,'08:00');assert.equal(a.draft.values.endTime,'09:00');assert.equal(a.draft.values.room,'305');assert.equal(a.draft.values.course,'Laboratorio Auxiliar');
});
await test('actividad académica: comas, fecha de entrega y hora de entrega',async()=>{
 for(const t of ['Crea una actividad académica con título entrega de prueba, curso Laboratorio Auxiliar, fecha mañana, hora de entrega 9 de la mañana, descripción revisar informe y tipo tarea',
 'Crea una actividad académica con título, entrega de prueba, curso, Laboratorio Auxiliar, fecha mañana, hora de entrega 9 de la mañana, descripción, revisar informe y tipo tarea']){
 const a=await fast(t);assert.equal(a.draft.resource,'academic');assert.equal(a.draft.values.title,'entrega de prueba');assert.equal(a.draft.values.course,'Laboratorio Auxiliar');assert.equal(a.draft.values.dueDate,tomorrow());assert.equal(a.draft.values.dueTime,'09:00');assert.equal(a.draft.values.description,'revisar informe');assert.equal(a.draft.values.type,'task');
 }
});
await test('recuerdo con creéis del reconocedor',async()=>{
 const a=await fast('Quiero que me creéis un recuerdo en mi espacio con título Nuestro primer viaje, fecha hoy y descripción un día muy especial juntos');
 assert.equal(a.draft.resource,'moment');assert.equal(a.draft.values.title,'Nuestro primer viaje');assert.equal(a.draft.values.description,'un día muy especial juntos');
});
await test('deseo conserva descripción después de coma',async()=>{
 const a=await fast('Crea un deseo en mi espacio con título Viajar al Cusco, categoría viaje, fecha objetivo mañana y descripción, conocer nuevos lugares juntos');
 assert.equal(a.draft.values.title,'Viajar al Cusco');assert.equal(a.draft.values.description,'conocer nuevos lugares juntos');assert.equal(a.draft.values.targetDate,tomorrow());
});
await test('fecha especial singular local y compartida',async()=>{
 for(const [space,k] of [['mi espacio','specialDate'],['nuestro espacio','sharedDate']]){
 const a=await fast('Quiero registrar una fecha especial en '+space+' con título cena especial, fecha mañana, categoría romántica y descripción, salir a cenar juntos');
 assert.equal(a.draft.resource,k);assert.equal(a.draft.values.title,'cena especial');assert.equal(a.draft.values.description,'salir a cenar juntos');assert.equal(a.draft.values.category,'romantic');assert.equal(a.draft.values.date,tomorrow());
 }
});
await test('carta compartida con todos los campos, todavía sin enviar',async()=>{
 const a=await fast('Envía una carta en nuestro espacio con título Para mi Moshito. Contenido: espero que tengas un hermoso día. Remitente Kaleb. Destinatario Dalia. Estilo lavanda y fecha de apertura mañana');
 assert.equal(a.draft.resource,'sharedLetter');assert.equal(a.draft.op,'send');assert.equal(a.draft.values.title,'Para mi Moshito');assert.equal(a.draft.values.content,'espero que tengas un hermoso día');assert.equal(a.draft.values.templateId,'lavender');assert.equal(a.draft.values.openDate,tomorrow());assert.equal(a.privateInput,true);
});
await test('consulta compartida de registros guardados no se convierte en creación',async()=>{
 fixture.shared.push({id:'x2',author_id:'a',title:'Una aventura juntos',date:'2026-12-28'});
 const t='Muéstrame los recuerdos que tenemos guardados en nuestro espacio';
 assert.equal(intentFor(t),'list');assert.deepEqual(operationOptions(t,candidates(t)),['sharedMoment.list']);
 const a=await fast(t);assert.match(a.text,/Una aventura juntos/);assert.equal(a.draft,undefined);
});
await test('renombre de deseo compartido, selecciona título ANTERIOR real',async()=>{
 fixture.sharedWish.push({id:'w',author_id:'a',title:'Conocer Japón',date:'2026-12-29',category:'travel',description:'Recorrer Japón juntos',status:'pending'});
 fixture.sharedWish.push({id:'w2',author_id:'a',title:'Viajar a Japón',date:'2026-12-30',category:'travel',description:'otro',status:'pending'});
 const a=await fast('Quiero que cambies el nombre del deseo Conocer Japón de nuestro espacio y que ahora se llame Viajar a Japón');
 assert.equal(a.draft.id,'w');assert.equal(a.draft.op,'edit');assert.equal(a.draft.values.title,'Viajar a Japón');assert.equal(a.draft.values.targetDate,'2026-12-29');assert.equal(a.draft.values.description,'Recorrer Japón juntos');
 assert.equal(fixture.sharedWish[0].title,'Conocer Japón');
 await executeJKAgentDraft(a.draft);assert.equal(fixture.log.at(-1).row.id,'w');assert.equal(fixture.log.at(-1).values.title,'Viajar a Japón');
});
await test('eliminar nota exacta, no confunde título corto',async()=>{
 fixture.notes.push({id:1,title:'Compras',type:'text',content:'x',category:'personal'},{id:2,title:'Compras de prueba',type:'checklist',items:[{text:'pan',completed:false}],category:'work'});
 const a=await fast('Elimina mi nota llamada Compras de prueba, por favor');
 assert.equal(a.draft.target,'note');assert.equal(a.draft.id,2);assert.equal(a.draft.op,'delete');assert.equal(fixture.notes.length,2);
 const b=await fast('Elimina mi nota llamada desconocida, por favor');assert.equal(b.draft,undefined);assert.match(b.text,/título exacto/);
 fixture.notes.push({id:3,title:'Compras de prueba',type:'text',content:'x'});const c=await fast('Elimina mi nota llamada Compras de prueba');assert.equal(c.draft,undefined);assert.match(c.text,/varios/);
});
await test('borrador sin campos y edición antes de confirmar',async()=>{
 const n=structured('Quiero crear una nota');assert.equal(n.title,'');assert.equal(n.content,'');
 const e=structured('Crea una actividad');assert.equal(e.date,'');
 const a=await fast('Quiero crear un recuerdo en mi espacio');assert.equal(a.draft.resource,'moment');assert.equal(a.draft.values.title,'');assert.match(a.text,/Me falta/);
 const b=await fast('Título, día bonito, fecha hoy, descripción salimos',{pending:a.draft});assert.equal(b.draft.values.title,'día bonito');assert.equal(b.draft.values.description,'salimos');assert.equal(b.draft.values.date,today());
});
await test('acción compuesta con variante ASR la nueva',()=>{
 const a=resolveContextualEdit('Me gustaría que la actividad de exposición de prueba pase a llamarse conferencia de prueba y que la nueva de las 10 de la mañana a las 2 de la tarde',{target:'event',rows:[{id:1,title:'exposición de prueba',date:'2026-12-29',time:'10:00',endTime:'11:00'}],scope:'event',now});
 assert.equal(a.changes.title,'conferencia de prueba');assert.equal(a.changes.time,'14:00');assert.equal(a.changes.endTime,'15:00');
});
await test('lectura no genera mutaciones; conversación y color no se secuestran',()=>{
 for(const [t,op] of [['Muéstrame los deseos guardados en nuestro espacio','list'],['Quiero que cambies el nombre del deseo Conocer Japón','edit'],['Quiero crear una nota','create']])assert.equal(intentFor(t),op);
 for(const t of ['No quiero que borres mi nota','Me gustaría visitar Cusco','¿Qué es una carta?','Quiero que cambies tu propio color a verde','¿Me recomiendas crear una nota?'])assert.deepEqual(candidates(t,{allowApp:true,recordScope:'event'}),[]);
 assert.equal(inferenceCalls,0);
});
console.log(count+' pruebas de contrato aprobadas. No son pruebas de Android ni de inferencia real.');

import {getJKState,saveJKPreferences} from './jkMemoryService';
import {normalizeAppAliases} from './jkConversation';
import {getProfile} from './profileService';
import {commandText,normalized} from './jkActionParser';

const settings={
    studiesEnabled:'Mis estudios',specialSectionEnabled:'Apartado especial',
    notificationSound:'Sonido de notificaciones',notificationVibration:'Vibración de notificaciones',
    dailySummaryEnabled:'Resumen diario',dailySummaryNotificationEnabled:'Aviso del resumen diario',
    backupReminderEnabled:'Recordatorio de respaldo',name:'Nombre de tu perfil',favoriteColor:'Color de The Time',assistantColor:'Color de tu asistente',assistantName:'Nombre de tu asistente',
};
export const jkSettingLabel=key=>settings[key]||'Ajuste';
const destinations={
    home:{page:'home',label:'Inicio'},calendar:{page:'calendar',label:'Agenda'},
    notes:{page:'notes',label:'Notas'},university:{page:'university',label:'Mis estudios'},
    dalia:{page:'dalia',label:'Apartado especial local'},
    shared:{page:'dalia',mode:'shared',label:'Nuestro espacio compartido'},
    moments:{page:'dalia',mode:'personal',space:'moments',label:'Recuerdos locales'},
    wishes:{page:'dalia',mode:'personal',space:'wishes',label:'Deseos locales'},
    dates:{page:'dalia',mode:'personal',space:'dates',label:'Fechas especiales locales'},
    letters:{page:'dalia',mode:'personal',space:'letters',label:'Cartas locales'},statistics:{page:'statistics',label:'Mis estadísticas'},
    notifications:{page:'notifications',label:'Notificaciones'},dailySummary:{page:'dailySummary',label:'Resumen diario'},
    settings:{page:'settings',label:'Ajustes'},account:{page:'settings',section:'account',label:'Mi cuenta'},
    backup:{page:'settings',section:'backup',label:'Copias de seguridad'},
    storage:{page:'settings',section:'storage',label:'Almacenamiento'},
    personal:{page:'settings',section:'personal',label:'Información personal'},
    appearance:{page:'settings',section:'appearance',label:'Apariencia'},
    studies:{page:'settings',section:'studies',label:'Configuración de estudios'},
    special:{page:'settings',section:'special',label:'Configuración de persona especial'},
};
const destination=x=>destinations[x];
const go=(x,text)=>({navigation:destination(x),text:text||'Claro, te llevo a '+destination(x).label+'.'});
const profileField=(q)=>{
    if(/\b(?:recordatorio de (?:respaldo|copia de seguridad)|avisos? de respaldo)\b/.test(q))return 'backupReminderEnabled';
    if(/\b(?:aviso|notificacion|recordatorio) (?:del|de) resumen diario\b/.test(q))return 'dailySummaryNotificationEnabled';
    if(/\b(?:sonido (?:de|de las) notificaciones|sonido de aviso)\b/.test(q))return 'notificationSound';
    if(/\b(?:vibracion (?:de|de las) notificaciones|vibracion de aviso)\b/.test(q))return 'notificationVibration';
    if(/\b(?:mis estudios|estudios|modulo (?:de )?estudios|espacio academico|universidad)\b/.test(q))return 'studiesEnabled';
    if(/\b(?:apartado especial|espacio especial|modulo (?:de )?persona especial|mi espacio especial)\b/.test(q))return 'specialSectionEnabled';
    if(/\bresumen diario\b/.test(q))return 'dailySummaryEnabled';
    return null;
};

const colors={verde:'#22c55e',azul:'#3b82f6',rojo:'#ef4444',morado:'#8b5cf6',violeta:'#8b5cf6',lila:'#a78bfa',rosa:'#ec4899',rosado:'#ec4899',amarillo:'#eab308',naranja:'#f97316',turquesa:'#14b8a6',celeste:'#0ea5e9',blanco:'#ffffff',negro:'#171717',gris:'#64748b'};
function colorRequest(text,q,assistantName){
    const cue=/\b(?:color|colores|apariencia|diseno|interfaz|tema|ponte|pintate|app|aplicacion|the time)\b/.test(q);
    if(!cue||! /\b(?:cambi\w*|modific\w*|pon\w*|quiero|quisiera|gustaria|personaliz\w*|haz\w*|pint\w*|prefiero|elige|usa|sea|tenga)\b/.test(q))return null;
    if(/\b(?:actividad|evento|carta|recuerdo|nota|deseo|curso|fecha especial)\b/.test(q))return null;
    const app=/\b(?:app|aplicacion|the time|interfaz|mi color favorito|color (?:principal|general))\b/.test(q);
    const assistant=/\b(?:tu (?:propio )?color|color (?:tuyo|propio|del asistente|de la ia|de jk)|tu (?:propia )?apariencia|tu (?:propio )?diseno|ponte|pintate|verte)\b/.test(q)||(assistantName&&q.includes('color de '+normalized(assistantName)));
    const found=[...text.matchAll(/#[0-9a-f]{6}\b|\b(?:verde|azul|rojo|morado|violeta|lila|rosa|rosado|amarillo|naranja|turquesa|celeste|blanco|negro|gris)\b/gi)].map(m=>({value:colors[normalized(m[0])]||m[0].toLowerCase(),index:m.index}));
    const many=new Set(found.map(v=>v.value)).size>1;
    const alternatives=many&&(!/\b(?:no me gusta|en vez de|en lugar de|de .+ a |por|quiero que)\b/.test(q)||/\b(?:o|u)\b/.test(q));
    if(app===Boolean(assistant)||!found.length||alternatives)return {kind:'colorClarify',scope:app&&!assistant?'app':assistant&&!app?'assistant':null,value:!alternatives?found.at(-1)?.value:null};
    return {kind:'color',key:assistant?'assistantColor':'favoriteColor',value:found.at(-1).value};
}

// Resuelve una pregunta de aclaración en el turno inmediatamente siguiente.
export function resolveJKColorClarification(input,previous,assistantName=''){
    if(!previous)return null;
    const text=commandText(normalizeAppAliases(input),assistantName),q=normalized(text);
    if(q.length>100||/\b(?:no|nunca|cancela|olvida|actividad|nota|estudios|carta)\b/.test(q))return null;
    const app=/^(?:(?:el |la )?(?:de |del )?)?(?:la )?(?:app|aplicacion|the time|interfaz)(?:\s|$)/.test(q);
    const self=/^(?:(?:el |la )?(?:de |del )?)?(?:tu (?:propio )?color|tuyo|ti|asistente|la ia)(?:\s|$)/.test(q);
    const v=[...text.matchAll(/#[0-9a-f]{6}\b|\b(?:verde|azul|rojo|morado|violeta|lila|rosa|rosado|amarillo|naranja|turquesa|celeste|blanco|negro|gris)\b/gi)];
    if(v.length>1||(!app&&!self&&!v.length))return null;
    if(!app&&!self&&v.length&&normalized(text).replace(normalized(v[0][0]),'').replace(/\b(?:color|de|a|en|mejor|quiero|el|por favor)\b/g,'').trim())return null;
    const scope=app?'app':self?'assistant':previous.scope;
    const value=v.length?colors[normalized(v[0][0])]||v[0][0].toLowerCase():previous.value;
    if(scope&&value)return {kind:'color',key:scope==='app'?'favoriteColor':'assistantColor',value};
    return {kind:'colorClarify',scope,value};
}

export function inferJKControl(input,assistantName='') {
    const text=commandText(normalizeAppAliases(input),assistantName),q=normalized(text);
    if(!q||/^(?:recuerda que|recuerda:|acuerdate de que|que es|que significa)/.test(q))return null;
    // Solo interpretar una orden explícita; extrae el nombre del final preservando sus tildes.
    const assistantRename=/^(?:(?:cambia(?:me)?|modifica|edita|actualiza)\s+(?:tu nombre|el nombre (?:del asistente|de jk|de la ia))\s+(?:a|por|como)\s+|(?:te llames|te llamaras|te quiero llamar|te llamare|tu nombre sea|te vas a llamar|vas a llamarte|ponte de nombre|llamate|renombrate(?: a)?|(?:desde hoy|desde ahora|a partir de ahora|de ahora en adelante|de aqui en adelante)\s+(?:te llames|te llamas|te llamaras|te quiero llamar|te llamare|te vas a llamar|vas a llamarte))\s+|(?:gustaria\s+)?(?:llamarte|llamar al asistente)\s+)/.exec(q);
    const later=/\b(?:adelante|desde hoy|desde ahora|a partir de ahora)\s+(?:te (?:llame|llames|llamaras|llamarte|llamas|vas a llamar)|vas a llamarte)\s+/.exec(q);
    const rename=assistantRename||(!/\b(?:si|como|cuando|que pasa|por que)\b/.test(q.slice(0,later?.index??0))?later:null);
    if(rename){
        const value=text.slice(rename.index+rename[0].length).replace(/\s+(?:mejor|porfa|por favor|gracias|de ahora en adelante)$/i,'').trim();
        if(/^[\p{L}][\p{L}\p{M} -]{0,23}$/u.test(value))return {kind:'assistantName',value};
        return {kind:'nameClarify'};
    }
    const color=colorRequest(text,q,assistantName);
    if(color)return color;
    const toggle=/^(activa(?:me|r)?|habilita(?:me|r)?|enciende|desactiva(?:me|r)?|inhabilita(?:me|r)?|apaga)\s+/.exec(q);
    if(toggle) {
        if(/\b(?:sincronizacion|vinculacion|cuenta)\b/.test(q))return {kind:'sync'};
        const key=profileField(q);
        if(key)return {kind:'toggle',key,value:!/^(?:desactiva|inhabilita|apaga)/.test(toggle[1])};
        return {kind:'unknownControl'};
    }
    const change=/^(?:cambia(?:me|r)?|modifica(?:me|r)?|actualiza(?:me|r)?|edita(?:me|r)?|pon(?:me)?)\s+(?:el\s+)?(?:mi\s+)?nombre(?:\s+(?:de|del)\s+(?:mi\s+)?perfil)?\s*(?:(?:a|por|como)\s+|:\s*)?/.exec(q);
    if(change && !/\b(?:tu nombre|nombre del asistente|nombre de (?:jk|mi pareja|mi persona especial|(?:la|una|mi) (?:actividad|nota|lista|carta|fecha especial)|(?:el|un) (?:evento|recordatorio|deseo|recuerdo)))\b/.test(q))return {kind:'name',value:text.slice(change[0].length).trim()};
    if(/^(?:inicia(?:r|me)? sesion|entra(?:r)? (?:a|en) (?:mi|la) cuenta|accede(?:r)? a (?:mi|la) cuenta|registrarme|crea(?:r|me)? (?:una|mi) cuenta|cierra(?:r)? sesion|salir de mi cuenta)\b/.test(q))return {kind:'account'};
    if(/^(?:sincroniza(?:me|r)?|vincula(?:me|r)?|desvincula(?:me|r)?)\b.*\b(?:cuenta|perfil|datos|sincronizacion)\b/.test(q))return {kind:'sync'};
    // Una copia nueva se crea desde JK; la restauración conserva el flujo preventivo original.
    if(/\b(?:copias? (?:de seguridad|cifrad[ao]s?|de respaldo)|respaldos?|backup)\b/.test(q)) {
        if(/^(?:no (?:hagas|crees|generes|exportes|restaures|importes|recuperes|verifiques|quiero|necesito)|cancela|deten)\b/.test(q))return {kind:'backupCancel'};
        if(/\b(?:restaur(?:a|ar|ame|es)|import(?:a|ar|ame|es)|recuper(?:a|ar|ame|es))\b/.test(q))return {kind:'backupRestore'};
        if(/\b(?:haz(?:me)?|crea(?:me|r|s)?|gener(?:a(?:me|r|s)?|o|es)|hacer|exporta(?:r|me|s)?|realiza(?:r|me|s)?|prepara(?:r|me|s)?|guard(?:a(?:me|r)?|es)|generes|hicieras|hiciera|hag(?:a|as)|hacerme|generarme|sac(?:a|ame|ar|ame|aras|aras)|crearas)\b/.test(q))return {kind:'backupCreate'};
        if(/\b(?:revis(?:a|ar|ame|es)|verific(?:a|ar|ame|ues)|comprueb(?:a|ame|es)|comprobar|comprueba|compruebes|compruebe|comprob(?:ar|aras|ase)|verifiques|valida(?:me|r)?|chequea(?:me|r)?|verificar)\b/.test(q))return {kind:'backupVerify'};
    }
    const nav=/^(?:abre(?:me|r)?|lleva(?:me|r)?\s+(?:a|al)|ve(?:te)?\s+(?:a|al)|vamos\s+(?:a|al)|ir\s+(?:a|al)|entra(?:r)?\s+(?:a|al|en)|navega(?:r)?\s+(?:a|al)|quiero ir\s+(?:a|al)|muestra(?:me)?\s+(?:la pantalla|el apartado|la configuracion)\s+(?:de|del))\s+(?:(?:el|la|los|las|mi|mis)\s+)?(.+)$/.exec(q);
    if(nav){
        const target=nav[1].trim();
        const map=[
            [/^(?:inicio|pantalla principal|home)$/,'home'],[/^(?:agenda|calendario)$/,'calendar'],[/^(?:notas|mis notas)$/,'notes'],
            [/^(?:estudios|universidad|mis estudios)$/,'university'],[/^(?:apartado especial|espacio especial|persona especial|apartado especial local|espacio personal)$/,'dalia'],
            [/^(?:nuestro espacio|espacio compartido|apartado compartido)$/,'shared'],
            [/^(?:recuerdos|momentos|recuerdos locales|momentos locales)$/,'moments'],
            [/^(?:deseos|deseos locales)$/,'wishes'],[/^(?:fechas especiales|fechas especiales locales)$/,'dates'],
            [/^(?:cartas|cartas locales)$/,'letters'],
            [/^(?:estadisticas|mis estadisticas)$/,'statistics'],[/^notificaciones$/,'notifications'],[/^resumen diario$/,'dailySummary'],
            [/^(?:ajustes|configuracion)$/,'settings'],[/^(?:cuenta|mi cuenta|inicio de sesion|sincronizacion)$/,'account'],
            [/^(?:copias? (?:de seguridad|cifrad[ao]s?|de respaldo)|respaldos?|backup)$/,'backup'],[/^almacenamiento$/,'storage'],
            [/^(?:informacion personal|perfil)$/,'personal'],[/^(?:apariencia|tema|colores)$/,'appearance'],
            [/^(?:configuracion de estudios|ajustes de estudios)$/,'studies'],[/^(?:configuracion de persona especial|ajustes de (?:persona|apartado) especial)$/,'special'],
        ];
        const found=map.find(([re])=>re.test(target));
        // Leave "abre la carta..." to its explicit privacy handler.
        if(found)return {kind:'nav',target:found[1]};
        if(/\b(?:nuestro espacio|compartido|cartas?|recuerdos?|deseos?|fechas especiales)\b/.test(target))return null;
        return {kind:'unknownControl'};
    }
    return null;
}

export async function processJKControl(result,pending) {
    if(result.kind==='backupCancel')return {text:'De acuerdo, no crearé ni restauraré ninguna copia.',privateInput:true};
    if(pending)return {text:'Hay un borrador pendiente. Confírmalo o cancélalo antes de continuar.',privateInput:result.kind.startsWith('backup')};
    if(result.kind==='backupCreate')return {draft:{kind:'backup'},privateInput:true,text:'Claro, puedo generar tu copia cifrada aquí mismo. Escribe una contraseña de al menos 12 caracteres en la tarjeta, no en el chat. Después elige dónde guardarla y pulsa Verificar archivo guardado para comprobarla.'};
    if(result.kind==='backupVerify')return {...go('backup','Te llevo a Copias de seguridad para comprobar un archivo que ya guardaste. Selecciona Verificar; no voy a restaurar datos.'),privateInput:true};
    if(result.kind==='backupRestore')return {...go('backup','Te llevo a Copias de seguridad para comprobar o restaurar un archivo de forma segura. No he reemplazado tus datos.'),privateInput:true};
    const profile=await getProfile();
    if(result.kind==='account')return go('account','Vamos a Mi cuenta. Allí podrás iniciar o cerrar sesión de forma segura. No me dictes tu contraseña.');
    if(result.kind==='sync')return go('account','Vamos a Mi cuenta. Allí puedes elegir la opción de vinculación o sincronización de perfil que prefieras. No activaré nada sin tu elección.');
    if(result.kind==='nav'){
        if(result.target==='university'&&!profile.studiesEnabled)return {text:'Mis estudios está desactivado. Puedes decirme «activa mis estudios».'};
        if(destination(result.target)?.page==='dalia'&&(!profile.hasSpecialPerson||!profile.specialSectionEnabled))return {text:'El apartado especial está desactivado. Puedes decirme «activa el apartado especial».'};
        return go(result.target);
    }
    if(result.kind==='toggle'){
        const {key,value}=result;
        if(key==='studiesEnabled'&&value&&!profile.educationLevel)return go('studies','Primero elige tu nivel de estudios. Te llevo a su configuración para completarlo.');
        if(key==='specialSectionEnabled'&&value&&(!profile.hasSpecialPerson||!profile.specialPersonName?.trim()))return go('special','Primero necesitamos configurar tu persona especial. Te llevo a sus ajustes.');
        if(Boolean(profile[key])===value)return {text:jkSettingLabel(key)+' ya está '+(value?'activado':'desactivado')+'. No hice cambios.'};
        return {draft:{kind:'control',key,value,previous:Boolean(profile[key])},text:'Claro. Te preparé el cambio de '+jkSettingLabel(key)+'. Confirma en la tarjeta'+(['studiesEnabled','specialSectionEnabled'].includes(key)&&!value?' (desactivar no elimina tus registros locales)':'')+'.'};
    }
    if(result.kind==='nameClarify')return {text:'¿Qué nombre quieres que use? Dime cómo quieres llamarme.'};
    if(result.kind==='colorClarify')return {text:result.scope?'¿Qué nuevo color quieres usar?':'¿Quieres cambiar el color de The Time o el de tu asistente?'+(result.value?'':' Dime también el color.'),clarifyColor:{scope:result.scope,value:result.value||null}};
    if(result.kind==='color'||result.kind==='assistantName'){
        const key=result.kind==='assistantName'?'assistantName':result.key;
        const prefs=(await getJKState()).preferences;
        const previous=key==='favoriteColor'?String(profile.favoriteColor||''):key==='assistantColor'?prefs.color:prefs.name;
        return {draft:{kind:'control',key,value:result.value,previous},text:'Te preparé el cambio de '+jkSettingLabel(key)+'. Revisa la tarjeta antes de confirmar.'};
    }
    if(result.kind==='name'){
        return {draft:{kind:'control',key:'name',value:result.value.slice(0,60),previous:String(profile.name||'')},text:'Te preparé el cambio de nombre de tu perfil de The Time. Revísalo y confirma. Si tu perfil está vinculado, se aplicarán sus reglas normales de sincronización.'};
    }
    return {text:'No identifiqué el ajuste o la pantalla. Dime cuál quieres abrir, activar o desactivar. No cambié nada.'};
}

export async function executeJKControl(draft,onSaveProfile) {
    if(draft?.kind!=='control'||!Object.hasOwn(settings,draft.key))throw new Error('Ajuste no permitido.');
    if(['assistantColor','assistantName'].includes(draft.key)){
        const field=draft.key==='assistantColor'?'color':'name',value=String(draft.value||'').trim(),old=(await getJKState()).preferences[field];
        if(old!==draft.previous)throw new Error('El ajuste cambió. Solicita el cambio de nuevo.');
        if(field==='color'?!/^#[\da-f]{6}$/i.test(value):!value||value.length>24||/[\r\n]/.test(value))throw new Error('Revisa el valor antes de guardar.');
        await saveJKPreferences({[field]:value});
        if((await getJKState()).preferences[field]!==value)throw new Error('No pude comprobar el ajuste.');
        return field==='name'?'Listo. Ahora me llamo '+value+'.':'Listo. Actualicé y comprobé mi color.';
    }
    if(typeof onSaveProfile!=='function')throw new Error('Falta integrar JK con App.jsx. Ejecuta instalar-jk-control.mjs.');
    const current=await getProfile(),key=draft.key;
    const old=['name','favoriteColor'].includes(key)?String(current[key]||''):Boolean(current[key]);
    if(old!==draft.previous){const error=new Error('El ajuste cambió desde que preparé la tarjeta. Pídemelo de nuevo.');error.uncertain=true;throw error;}
    const value=['name','favoriteColor'].includes(key)?String(draft.value||'').trim():draft.value;
    if(key==='name'?(!value||value.length>60):key==='favoriteColor'?!/^#[\da-f]{6}$/i.test(value):typeof value!=='boolean')throw new Error('Revisa el valor antes de guardar.');
    if(key==='studiesEnabled'&&value&&!current.educationLevel)throw new Error('Primero configura tu nivel de estudios.');
    if(key==='specialSectionEnabled'&&value&&(!current.hasSpecialPerson||!current.specialPersonName?.trim()))throw new Error('Primero configura tu persona especial.');
    await onSaveProfile({...current,[key]:value});
    const verified=await getProfile();
    if((['name','favoriteColor'].includes(key)?verified[key]:Boolean(verified[key]))!==value){const error=new Error('No pude comprobar el cambio. Revisa Ajustes.');error.uncertain=true;throw error;}
    return key==='favoriteColor'?'Listo. Actualicé y comprobé el color de The Time.':key==='name'?'Listo, tu nombre de perfil ahora es '+value+'.':('Listo. '+jkSettingLabel(key)+': '+(value?'activado':'desactivado')+'.');
}

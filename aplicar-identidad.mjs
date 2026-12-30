import fs from 'node:fs';
import path from 'node:path';

const args=process.argv.slice(2);
const check=args.includes('--check');
const root=path.resolve(args.find(x=>x!=='--check')||process.cwd());
const pkg='com.kalheb.thetime';
const res='android/app/src/main/res';
const java='android/app/src/main/java/com/kalheb/thetime';
const palette=[
  ['Lavanda','#8b7cf6'],['Rosa','#f472b6'],['Azul','#60a5fa'],['Verde','#34d399'],
  ['Dorado','#fbbf24'],['Coral','#fb7185'],['Turquesa','#2dd4bf'],['Naranja','#fb923c']
];
const file=(rel)=>path.join(root,rel);
const exists=rel=>fs.existsSync(file(rel));
const read=rel=>fs.readFileSync(file(rel),'utf8');
const changes=new Map();
function fail(msg){throw new Error(msg)}
function stage(rel,content,existing=false){
  if(exists(rel)){
    const previous=read(rel);
    if(previous.replace(/\r\n/g,'\n')===content.replace(/\r\n/g,'\n'))return;
    if(!existing)fail('Ya existe un archivo diferente con el nombre '+rel+'. No se sobrescribió nada.');
  }
  changes.set(rel,content);
}
function onlyOnce(source,pattern,change,label){
  const matches=[...source.matchAll(new RegExp(pattern.source,pattern.flags.replace(/g/g,'')+'g'))];
  if(matches.length!==1)fail('No se encontró un único punto de integración en '+label+'. Comparte tu archivo actualizado.');
  return source.replace(pattern,change);
}
const xml='<?xml version="1.0" encoding="utf-8"?>\n';
const ns='xmlns:android="http://schemas.android.com/apk/res/android"';
const slug=n=>n.toLowerCase();
const alias=n=>'.TheTimeLauncher'+n;
const icon=n=>'@mipmap/thetime_brand_'+slug(n);
const brandMark='THE_TIME_BRAND_V1';
const pathLogo='M21,23 Q25,19 32,19 H78 Q85,19 84,25 Q83,31 76,31 H49 L32,77 Q29,84 23,81 Q18,79 21,71 L36,31 H24 Q15,33 16,27 Q17,25 21,23 Z';
const pathArc='M77,34 A27,27 0,0 1,40 73';
const pathHands='M50,44 L59,52 L73,44';
const pathCenter='M59,48.3 A3.7,3.7 0,1 1,59 55.7 A3.7,3.7 0,1 1,59 48.3 Z';
function rgb(hex){return hex.match(/[\da-f]{2}/gi).map(x=>parseInt(x,16))}
function mix(a,b,t){const q=rgb(a),r=rgb(b);return '#'+q.map((v,i)=>Math.round(v*t+r[i]*(1-t)).toString(16).padStart(2,'0')).join('').toUpperCase()}
function foreground(light,mono=false,small=false){
  const viewport=small?100:108, scale=small?1:0.78, translate=small?0:15;
  return xml+`<vector ${ns} android:width="${small?24:108}dp" android:height="${small?24:108}dp" android:viewportWidth="${viewport}" android:viewportHeight="${viewport}">
    <group android:scaleX="${scale}" android:scaleY="${scale}" android:translateX="${translate}" android:translateY="${translate}">
        <path android:pathData="${pathArc}" android:fillColor="#00000000" android:strokeColor="${mono?'#FFFFFF':light}" android:strokeWidth="6.5"/>
        <path android:pathData="${pathLogo}" android:fillColor="#FFFFFF"/>
        <path android:pathData="${pathHands}" android:fillColor="#00000000" android:strokeColor="#FFFFFF" android:strokeWidth="3.5" android:strokeLineCap="round" android:strokeLineJoin="round"/>
        <path android:pathData="${pathCenter}" android:fillColor="#FFFFFF"/>
    </group>
</vector>
`;
}
function adaptive(n,monochrome){
  const s=slug(n);
  return xml+`<adaptive-icon ${ns}>
    <background android:drawable="@drawable/thetime_brand_bg_${s}"/>
    <foreground android:drawable="@drawable/thetime_brand_fg_${s}"/>
${monochrome?'    <monochrome android:drawable="@drawable/thetime_brand_mono"/>\n':''}</adaptive-icon>
`;
}
try{
  const required=['package.json','src/components/Logo.jsx','src/styles/logo.css','src/App.jsx','src/services/notificationGateway.js',java+'/MainActivity.java','android/app/src/main/AndroidManifest.xml'];
  for(const f of required)if(!exists(f))fail('Falta '+f+'. Ejecuta el comando en la carpeta principal de TheTime.');
  const logo=read(required[1]).replace(/\s+/g,' ').replace(/,\s*/g,' ').trim();
  if(!logo.includes('M 77 34 A 27 27 0 0 1 40 73')||!logo.includes('M 50 44 L 59 52 L 73 44')||!logo.includes('L 32 77'))fail('El Logo.jsx de tu proyecto cambió; hay que revisar el diseño antes de generar iconos.');
  if(!read(required[2]).includes('color-mix'))fail('El archivo logo.css no coincide con el logotipo revisado.');
  const manifestPath=required[6];
  let manifest=read(manifestPath);
  if(!manifest.includes(brandMark)){
    if(/android:name\s*=\s*["']\.?TheTimeLauncher/.test(manifest))fail('Hay aliases de icono previos. No se cambiará el manifest automáticamente.');
    const mainPattern=/<activity\b(?=[^>]*\bandroid:name\s*=\s*["'](?:\.MainActivity|com\.kalheb\.thetime\.MainActivity)["'])[^>]*>[\s\S]*?<\/activity>/;
    manifest=onlyOnce(manifest,mainPattern,main=>{
      const filters=[...main.matchAll(/<intent-filter\b[^>]*>[\s\S]*?<\/intent-filter>/g)];
      const launcher=filters.filter(x=>x[0].includes('android.intent.action.MAIN')&&x[0].includes('android.intent.category.LAUNCHER'));
      if(launcher.length!==1)fail('Se esperaba exactamente un intent-filter LAUNCHER de MainActivity.');
      if(!/android:exported\s*=\s*["']true["']/.test(main))fail('MainActivity no está exportada. Revisión manual necesaria.');
      const cleaned=main.replace(launcher[0][0],'<!-- Launcher migrado a aliases de The Time. -->');
      return cleaned+'\n        <!-- '+brandMark+' -->\n'+palette.map(([n],i)=>`        <activity-alias android:name="${alias(n)}"
            android:targetActivity=".MainActivity" android:enabled="${i===0?'true':'false'}"
            android:exported="true" android:icon="${icon(n)}" android:label="@string/app_name">
            <intent-filter>
                <action android:name="android.intent.action.MAIN"/>
                <category android:name="android.intent.category.LAUNCHER"/>
            </intent-filter>
        </activity-alias>`).join('\n');
    },'AndroidManifest.xml / MainActivity');
    manifest=onlyOnce(manifest,/<application\b[^>]*>/,app=>{
      if(!/android:icon\s*=\s*["'][^"']+["']/.test(app))fail('Falta android:icon en application.');
      app=app.replace(/android:icon\s*=\s*["'][^"']+["']/,'android:icon="@mipmap/thetime_brand_lavanda"');
      if(/android:roundIcon\s*=/.test(app))app=app.replace(/android:roundIcon\s*=\s*["'][^"']+["']/,'android:roundIcon="@mipmap/thetime_brand_lavanda"');
      else app=app.replace(/>$/,' android:roundIcon="@mipmap/thetime_brand_lavanda">');
      return app;
    },'AndroidManifest.xml / application');
    stage(manifestPath,manifest,true);
  }else{
    for(const [n] of palette)if(!manifest.includes('android:name="'+alias(n)+'"'))fail('Instalación anterior incompleta. Revisa el manifest.');
  }

  for(const [n,color] of palette){
    const s=slug(n),light=mix(color,'#ffffff',.85),dark=mix(color,'#080e25',.45),main=mix(color,'#000000',.90);
    stage(`${res}/drawable/thetime_brand_bg_${s}.xml`,xml+`<shape ${ns} android:shape="rectangle">
    <gradient android:angle="315" android:startColor="${light}" android:centerColor="${dark}" android:endColor="${main}"/>
</shape>
`);
    stage(`${res}/drawable/thetime_brand_fg_${s}.xml`,foreground(light));
    stage(`${res}/mipmap-anydpi-v26/thetime_brand_${s}.xml`,adaptive(n,false));
    stage(`${res}/mipmap-anydpi-v33/thetime_brand_${s}.xml`,adaptive(n,true));
  }
  stage(res+'/drawable/thetime_brand_mono.xml',foreground('#FFFFFF',true));
  // Separate status-bar glyph; transparent background, as required by Android.
  stage(res+'/drawable/ic_stat_thetime.xml',foreground('#FFFFFF',true,true));
  const javaSrc=`package ${pkg};

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Locale;

@CapacitorPlugin(name = "TheTimeBrand")
public class TheTimeBrandPlugin extends Plugin {
    private static final String[] COLORS = { ${palette.map(x=>'"'+x[1]+'"').join(', ')} };
    private static final String[] SUFFIXES = { ${palette.map(x=>'"'+x[0]+'"').join(', ')} };

    private boolean isEnabled(PackageManager pm, ComponentName component, int index) {
        int state = pm.getComponentEnabledSetting(component);
        return state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
            || (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && index == 0);
    }

    @PluginMethod
    public synchronized void setLauncherColor(PluginCall call) {
        String requested = call.getString("color", COLORS[0]).toLowerCase(Locale.ROOT);
        int target = 0;
        for (int i = 0; i < COLORS.length; i++) {
            if (COLORS[i].equals(requested)) { target = i; break; }
        }
        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        ComponentName[] components = new ComponentName[COLORS.length];
        try {
            boolean changed = false;
            for (int i = 0; i < components.length; i++) {
                components[i] = new ComponentName(context.getPackageName(),
                    context.getPackageName() + ".TheTimeLauncher" + SUFFIXES[i]);
                // Detect missing aliases before changing any enabled state.
                pm.getActivityInfo(components[i], PackageManager.MATCH_DISABLED_COMPONENTS);
                changed |= isEnabled(pm, components[i], i) != (i == target);
            }
            if (changed) {
                if (Build.VERSION.SDK_INT >= 33) {
                    ArrayList<PackageManager.ComponentEnabledSetting> updates = new ArrayList<>();
                    for (int i = 0; i < components.length; i++) {
                        if (isEnabled(pm, components[i], i) != (i == target)) {
                            updates.add(new PackageManager.ComponentEnabledSetting(components[i],
                                i == target ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                                    : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                                PackageManager.DONT_KILL_APP));
                        }
                    }
                    if (!updates.isEmpty()) pm.setComponentEnabledSettings(updates);
                } else {
                    // Keep an accessible launcher at every stage on Android 8–12.
                    if (!isEnabled(pm, components[target], target)) {
                        pm.setComponentEnabledSetting(components[target],
                            PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
                    }
                    for (int i = 0; i < components.length; i++) {
                        if (i != target && isEnabled(pm, components[i], i)) {
                            pm.setComponentEnabledSetting(components[i],
                                PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                        }
                    }
                }
            }
            JSObject result = new JSObject();
            result.put("color", COLORS[target]);
            result.put("changed", changed);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("No se pudo actualizar el icono de The Time", e);
        }
    }
}
`;
  stage(java+'/TheTimeBrandPlugin.java',javaSrc);
  let activity=read(required[5]);
  if(!activity.includes('registerPlugin(TheTimeBrandPlugin.class)')){
    activity=onlyOnce(activity,/^(\s*)super\.onCreate\(savedInstanceState\);/m,'$1registerPlugin(TheTimeBrandPlugin.class);\n$1super.onCreate(savedInstanceState);','MainActivity.java');
    stage(required[5],activity,true);
  }
  const brandService=`import { Capacitor, registerPlugin } from '@capacitor/core';
import { getProfile } from './profileService';

export const BRAND_COLORS = Object.freeze(${JSON.stringify(palette.map(x=>x[1]))});
export const DEFAULT_BRAND_COLOR = BRAND_COLORS[0];
export function normalizeBrandColor(value) {
  const color = typeof value === 'string' ? value.toLowerCase().trim() : '';
  return BRAND_COLORS.includes(color) ? color : DEFAULT_BRAND_COLOR;
}

const NativeBrand = registerPlugin('TheTimeBrand');
let queue = Promise.resolve();
let lastApplied;
export function syncAndroidBrandColor(value) {
  const color = normalizeBrandColor(value);
  if (Capacitor.getPlatform() !== 'android') return Promise.resolve();
  const task = queue.then(async () => {
    if (lastApplied === color) return;
    const result = await NativeBrand.setLauncherColor({ color });
    lastApplied = normalizeBrandColor(result.color);
    return result;
  });
  queue = task.catch(() => {});
  return task;
}

export async function getNotificationBranding() {
  // Tinted by Android according to its notification template / system settings.
  const profile = await getProfile();
  return { smallIcon: 'ic_stat_thetime', iconColor: normalizeBrandColor(profile.favoriteColor) };
}
`;
  stage('src/services/androidBrandService.js',brandService);
  let app=read('src/App.jsx');
  if(!app.includes('syncAndroidBrandColor')){
    app="import { syncAndroidBrandColor } from './services/androidBrandService';\n"+app;
    const marker=/useEffect\(\(\)\s*=>\s*\{\s*if\s*\(!profile\)\s*return;\s*const root\s*=\s*document\.documentElement;/;
    app=onlyOnce(app,marker,m=>`useEffect(() => {
    if (!profile?.onboardingCompleted) return;
    void syncAndroidBrandColor(profile.favoriteColor).catch(error => {
      console.warn('No se pudo actualizar el icono de The Time:', error);
    });
  }, [profile?.onboardingCompleted, profile?.favoriteColor]);

  `+m,'App.jsx / efecto de tema');
    stage('src/App.jsx',app,true);
  }
  let gateway=read('src/services/notificationGateway.js');
  if(!gateway.includes('getNotificationBranding')){
    gateway="import { getNotificationBranding } from './androidBrandService';\n"+gateway;
    gateway=onlyOnce(gateway,/const configuredNotifications\s*=\s*notifications\.map\(item\s*=>\s*\(\{\s*\.\.\.item,/,m=>"const branding = await getNotificationBranding();\n    "+m+"\n        ...branding,", 'notificationGateway.js / programar');
    // Preserve existing channel refresh behavior; decorate the reminders it already reprograms.
    gateway=onlyOnce(gateway,/(const pending\s*=\s*await LocalNotifications\.getPending\(\);\s*for\s*\(const item of pending\.notifications\)\s*\{)/,m=>m.replace(/for\s*\(/,'const branding = await getNotificationBranding();\n    for ('),'notificationGateway.js / pendientes');
    gateway=onlyOnce(gateway,/\.\.\.item,\s*channelId,\s*schedule:/,'...item,\n                ...branding,\n                channelId,\n                schedule:','notificationGateway.js / refresh');
    stage('src/services/notificationGateway.js',gateway,true);
  }
  // No global capacitor config rewrite: scheduling uses per-notification icon properties.
  console.log(check?'REVISIÓN SIN MODIFICAR ARCHIVOS':'ACTUALIZACIÓN DE IDENTIDAD THE TIME');
  console.log('Proyecto: '+root);
  if(!changes.size){console.log('Ya está aplicado; no hay cambios.');process.exit(0)}
  console.log('Archivos a actualizar/crear: '+changes.size);
  if(check){for(const f of changes.keys())console.log('  '+f);process.exit(0)}
  const backup=path.join(root,'.thetime-backups','identidad-'+new Date().toISOString().replace(/[:.]/g,'-'));
  const entries=[];
  // Backup/validate all existing targets before any write.
  for(const [rel,content] of changes){
    const original=exists(rel);
    entries.push({path:rel,existed:original});
    if(original){
      const to=path.join(backup,rel);fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(file(rel),to);
    }
  }
  fs.mkdirSync(backup,{recursive:true});
  fs.writeFileSync(path.join(backup,'cambios.json'),JSON.stringify(entries,null,2));
  const written=[];
  try{
    for(const [rel,content] of changes){
      fs.mkdirSync(path.dirname(file(rel)),{recursive:true});fs.writeFileSync(file(rel),content);written.push(rel);
    }
  }catch(error){
    for(const rel of written.reverse()){
      const original=entries.find(x=>x.path===rel);
      if(original.existed)fs.copyFileSync(path.join(backup,rel),file(rel));
      else fs.rmSync(file(rel),{force:true});
    }
    throw error;
  }
  console.log('Listo. Copia de seguridad de archivos modificados: '+backup);
  console.log('Ahora ejecuta npm run build y npx cap sync android. Instala la actualización SIN desinstalar la app.');
}catch(error){console.error('DETENIDO: '+error.message);process.exitCode=1}

// No user data, session, authentication token or device identifiers are sent.
export const REPOSITORY='https://github.com/JurgensAlemy/the_time';
const API='https://api.github.com/repos/JurgensAlemy/the_time/releases/latest';

const versionPattern=/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
export function compareVersions(a,b) {
  if(!versionPattern.test(a)||!versionPattern.test(b)) throw new Error('Versión no válida.');
  const x=a.split('.').map(Number), y=b.split('.').map(Number);
  for(let i=0;i<3;i++) if(x[i]!==y[i]) return Math.sign(x[i]-y[i]);
  return 0;
}
export function parseRelease(release,installed){
  if(!release||release.draft!==false||release.prerelease!==false||typeof release.tag_name!=='string'||!release.tag_name.startsWith('v'))throw new Error('Release estable no disponible.');
  const version=release.tag_name.slice(1);
  const newer=compareVersions(version,installed)>0;
  if(!newer)return {kind:'current',version};
  const name='TheTime-'+version+'.apk';
  const url=REPOSITORY+'/releases/download/v'+version+'/'+name;
  const asset=Array.isArray(release.assets)&&release.assets.find(a=>a.name===name&&a.browser_download_url===url&&a.state==='uploaded'&&Number.isSafeInteger(a.size)&&a.size>0);
  if(!asset)throw new Error('La nueva versión aún no tiene un APK publicado.');
  return {kind:'android',version,url,size:asset.size};
}
export function parseWebVersion(remote,installed,build){
  if(!remote||typeof remote.version!=='string'||typeof remote.build!=='string'||!/^[a-f0-9]{16}$/.test(remote.build)||!/^[a-f0-9]{16}$/.test(build))throw new Error('Información web no válida.');
  const comparison=compareVersions(remote.version,installed);
  return {kind:comparison>0||(comparison===0&&remote.build!==build)?'web':'current',version:remote.version,build:remote.build};
}
async function requestJson(url){
  const control=new AbortController();
  const timer=setTimeout(()=>control.abort(),15000);
  try{
    const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:control.signal,headers:{Accept:'application/json'}});
    if(!response.ok)throw new Error(response.status===403||response.status===429?'El servidor limitó las consultas. Inténtalo más tarde.':'No se pudo consultar la última versión.');
    return await response.json();
  }finally{clearTimeout(timer);}
}
export async function checkAndroidUpdate(installed){
  return parseRelease(await requestJson(API),installed);
}
export async function checkWebUpdate(installed,build){
  const result=parseWebVersion(await requestJson('/the-time-version.json?check='+Date.now()),installed,build);
  if('serviceWorker' in navigator){
    const registration=await navigator.serviceWorker.getRegistration('/');
    if(registration){
      // Never skipWaiting, clear caches or reload: allow the user to save work and close clients.
      await registration.update();
      if(registration.waiting&&result.kind==='current')return {...result,kind:'web'};
    }
  }
  return result;
}

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','dist-pwa');
const names=['index.html','sw.js','thetime-pwa/manifest.webmanifest','thetime-pwa/icon-192.png','thetime-pwa/icon-512.png','thetime-pwa/apple-touch-icon.png','thetime-pwa/install.js','thetime-pwa/install.css'];
try {
  for(const name of names)if(!fs.statSync(path.join(root,name)).isFile())throw new Error('Falta '+name);
  const manifest=JSON.parse(fs.readFileSync(path.join(root,names[2]),'utf8'));
  if(manifest.display!=='standalone'||manifest.start_url!=='/'||manifest.scope!=='/')throw new Error('Manifiesto incorrecto.');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  for(const s of ['viewport-fit=cover','rel="manifest"','apple-touch-icon','/thetime-pwa/install.js'])if(!html.includes(s))throw new Error('Falta '+s+' en HTML.');
  const release=JSON.parse(fs.readFileSync(path.join(root,'../src/config/release.json'),'utf8'));
  const info=JSON.parse(fs.readFileSync(path.join(root,'the-time-version.json'),'utf8'));
  if(info.version!==release.pwaVersion||!/^[0-9a-f]{16}$/u.test(info.build)||!html.includes('name="the-time-build" content="'+info.build+'"')||!html.includes('name="the-time-version" content="'+info.version+'"'))throw new Error('Información de versión PWA incorrecta.');
  const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  const urls=JSON.parse(sw.match(/const STATIC=(\[[^\n]+\]);/)?.[1]||'null');
  if(!Array.isArray(urls)||!urls.includes('/index.html')||!urls.includes('/thetime-pwa/install.js'))throw new Error('Precaché incompleta.');
  if(urls.includes('/the-time-version.json')||!sw.includes(JSON.stringify(info.build)))throw new Error('Información de actualización en caché incorrecta.');
  for(const url of urls){
    if(!url.startsWith('/')||url.includes('://')||url.includes('?'))throw new Error('Ruta de precaché no válida.');
    const f=path.resolve(root,'.'+decodeURIComponent(url));
    if(!f.startsWith(root+path.sep)||!fs.statSync(f).isFile())throw new Error('Recurso inexistente: '+url);
  }
  for(const icon of ['icon-192.png','icon-512.png','apple-touch-icon.png']){
    const b=fs.readFileSync(path.join(root,'thetime-pwa',icon));
    const n=icon==='icon-192.png'?192:icon==='icon-512.png'?512:180;
    if(b.readUInt32BE(16)!==n||b.readUInt32BE(20)!==n)throw new Error('Dimensiones incorrectas: '+icon);
  }
  // THE_TIME_DOWNLOAD_PORTAL_V1
  for (const name of ['index.html','portal.css','assets/logo.png','assets/the-time-agenda.webp','assets/the-time-jk.webp','assets/the-time-notas.webp']){
    if(!fs.statSync(path.join(root,'descargar',name)).isFile())throw new Error('Falta recurso del portal: '+name);
  }
  const portalHtml=fs.readFileSync(path.join(root,'descargar','index.html'),'utf8');
  if(!portalHtml.includes('https://github.com/JurgensAlemy/the_time/releases/download/v'+release.publishedAndroidVersion+'/TheTime-'+release.publishedAndroidVersion+'.apk')||!portalHtml.includes('href="/"'))throw new Error('Enlaces de descarga del portal incorrectos.');
  console.log('VERIFICACIÓN PORTAL: HTML, estilos, capturas y rutas correctos.');
  console.log('VERIFICACIÓN PWA: manifiesto, iconos, HTML, service worker y '+urls.length+' recursos presentes.');
  console.log('La comprobación de archivos no sustituye la prueba en Safari y en modo avión.');
}catch(e){console.error(e.message);process.exitCode=1;}

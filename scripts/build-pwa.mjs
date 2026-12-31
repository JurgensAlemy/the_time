/* The Time: producción web instalable separada de dist/ (Android). */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist-pwa');
const templates = path.join(root, 'scripts', 'thetime-pwa');
const prefix = '[The Time PWA]';
const release = JSON.parse(fs.readFileSync(path.join(root,'src/config/release.json'),'utf8'));
const semver = /^\d+\.\d+\.\d+$/;
if(!semver.test(release.pwaVersion)||!semver.test(release.publishedAndroidVersion))throw new Error('Versión no válida en src/config/release.json');
const blocked = /(?:^|\/)(?:\.env(?:\.|$)|google-services\.json|service[-_]?account[^/]*\.json|jk-model(?:\/|$)|jk-asr(?:\/|$)|jk-voice(?:\/|$))|\.(?:gguf|onnx|apk|aab|jks|keystore|pem|p12|key)$/i;
const allowed = /\.(?:html|js|mjs|css|json|webmanifest|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|wasm|mp3|wav|ogg|mp4)$/i;

export function preparePwaOutput(dir = out, source = templates) {
  const index = path.join(dir, 'index.html');
  if (!fs.existsSync(index)) throw new Error('No existe dist-pwa/index.html. Compila Vite primero.');
  const pwaDir = path.join(dir, 'thetime-pwa');
  if (fs.existsSync(pwaDir)) throw new Error('Colisión: dist-pwa/thetime-pwa ya existe. Revisa public/.');
  fs.mkdirSync(pwaDir, { recursive: true });
  for (const name of ['manifest.webmanifest','install.js','install.css','icon-192.png','icon-512.png','apple-touch-icon.png']) {
    fs.copyFileSync(path.join(source,name),path.join(pwaDir,name));
  }

  let html = fs.readFileSync(index, 'utf8');
  if (!/<\/head\s*>/i.test(html)) throw new Error('El HTML de Vite no contiene cierre head.');
  html = html.replace(/<html\b[^>]*>/i, m => /\blang\s*=/.test(m) ? m.replace(/\blang\s*=\s*(["']).*?\1/i,'lang="es"') : m.replace('>',' lang="es">'));
  const relevantMeta = /\bname\s*=\s*["'](?:viewport|theme-color|apple-mobile-web-app-capable|apple-mobile-web-app-status-bar-style|apple-mobile-web-app-title|mobile-web-app-capable)["']/i;
  html = html.replace(/<meta\b[^>]*>/gi, m => relevantMeta.test(m) ? '' : m);
  html = html.replace(/<link\b[^>]*>/gi, m => /\brel\s*=\s*["'](?:icon|shortcut icon|apple-touch-icon(?:-precomposed)?|manifest)["']/i.test(m) ? '' : m);
  html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i,'<title>The Time</title>');
  const head = [
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '<meta name="theme-color" content="#111019">',
    '<meta name="the-time-version" content="'+release.pwaVersion+'">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-title" content="The Time">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
    '<link rel="manifest" href="/thetime-pwa/manifest.webmanifest">',
    '<link rel="apple-touch-icon" href="/thetime-pwa/apple-touch-icon.png">',
    '<link rel="icon" type="image/png" href="/thetime-pwa/icon-192.png">',
    '<link rel="stylesheet" href="/thetime-pwa/install.css">',
    '<script defer src="/thetime-pwa/install.js"></script>'
  ].join('\n    ');
  html = html.replace(/<\/head\s*>/i, head+'\n  </head>');
  fs.writeFileSync(index,html,'utf8');

  function walk(folder) {
    return fs.readdirSync(folder,{withFileTypes:true}).flatMap(entry=>{
      const p=path.join(folder,entry.name);
      if(entry.isSymbolicLink())throw new Error('Enlace simbólico inesperado en la salida: '+entry.name);
      return entry.isDirectory()?walk(p):[p];
    });
  }
  const files = walk(dir).map(p=>path.relative(dir,p).split(path.sep).join('/')).sort();
  if (files.some(f=>blocked.test(f))) throw new Error('La salida contiene archivos privados o modelos Android. No publiques dist-pwa; revisa public/.');
  if (files.includes('sw.js')) throw new Error('Existe otro service worker sw.js. No se sobrescribirá.');
  const assets=files.filter(f=>allowed.test(f) && !f.endsWith('.map'));
  if (!assets.includes('index.html')) throw new Error('Falta index.html en precaché.');
  let total=0;
  const digest=createHash('sha256');
  for (const f of assets) {
    const contents=fs.readFileSync(path.join(dir,f));
    total+=contents.length;
    digest.update(f+'\0');digest.update(contents);
  }
  if (total > 64*1024*1024) throw new Error('La precaché superaría 64 MiB. Revisa archivos innecesarios en public/.');
  const worker=fs.readFileSync(path.join(source,'sw-template.js'),'utf8');
  digest.update(worker);
  const version=digest.digest('hex').slice(0,16);
  const urls=assets.map(f=>'/'+f.split('/').map(encodeURIComponent).join('/'));
  const sw=worker.replace('__THE_TIME_CACHE_VERSION__',JSON.stringify(version)).replace('__THE_TIME_STATIC_ASSETS__',JSON.stringify(urls));
  fs.writeFileSync(path.join(dir,'sw.js'),sw,'utf8');
  // The digest is computed before inserting it in index.html to avoid a hash cycle.
  fs.writeFileSync(index,html.replace(/<\/head\s*>/i,'<meta name="the-time-build" content="'+version+'">\n</head>'),'utf8');
  // Deliberately excluded from the precache: always query the live deployment.
  fs.writeFileSync(path.join(dir,'the-time-version.json'),JSON.stringify({version:release.pwaVersion,build:version})+'\n','utf8');
  console.log(prefix,'Salida instalable:',dir);
  console.log(prefix,assets.length,'archivos estáticos ·', (total/1024/1024).toFixed(2),'MiB de precaché · versión',version);
  return {version,urls,total};
}

function build() {
  const vite=path.join(root,'node_modules','vite','bin','vite.js');
  if(!fs.existsSync(vite))throw new Error('No está instalado Vite. Ejecuta npm ci primero.');
  const result=spawnSync(process.execPath,[vite,'build','--base','/','--outDir','dist-pwa','--emptyOutDir'],{
    cwd:root,stdio:'inherit',env:{...process.env,VITE_THE_TIME_PWA:'1'}
  });
  if(result.error)throw result.error;
  if(result.status!==0)throw new Error('Falló la compilación de Vite. No se generó una PWA válida.');
  preparePwaOutput();
  // THE_TIME_DOWNLOAD_PORTAL_V1: fuera de la precaché de la app.
  const portalTarget = path.join(out, 'descargar');
  if (fs.existsSync(portalTarget)) throw new Error('Colisión: dist-pwa/descargar ya existe.');
  fs.cpSync(path.join(root, 'scripts', 'thetime-descargas'), portalTarget, { recursive: true, errorOnExist: true, force: false });
  // The portal keeps the last APK that actually exists until the maintainer changes this value.
  const portalIndex=path.join(portalTarget,'index.html');
  const portalHtml=fs.readFileSync(portalIndex,'utf8').replaceAll('1.0.1',release.publishedAndroidVersion);
  fs.writeFileSync(portalIndex,portalHtml,'utf8');
  console.log(prefix, 'Portal de descarga: /descargar/index.html');
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{build();}catch(e){console.error(prefix,e.message);process.exitCode=1;}
}

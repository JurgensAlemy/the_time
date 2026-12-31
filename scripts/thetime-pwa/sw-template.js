'use strict';
// Solo recursos estáticos explícitamente enumerados por el build. No API, sesiones, fotos ni datos de usuario.
const PREFIX='the-time-pwa-';
const CACHE=PREFIX+__THE_TIME_CACHE_VERSION__;
const STATIC=__THE_TIME_STATIC_ASSETS__;
const URLS=new Set(STATIC);
self.addEventListener('install', event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(STATIC.map(url=>new Request(url,{cache:'reload',credentials:'same-origin'})));
  })());
  // No skipWaiting: no sustituimos una versión mientras haya una pantalla activa.
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  if(req.mode==='navigate'&&(url.pathname==='/'||url.pathname==='/index.html')){
    event.respondWith((async()=>{
      try{return await fetch(req);}
      catch{
        // Nunca persistir callbacks de autenticación ni sus parámetros.
        if(url.search)return new Response('Necesitas conexión para completar esta operación.',{
          status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}
        });
        const saved=await (await caches.open(CACHE)).match('/index.html');
        return saved||new Response('Conéctate a internet para preparar The Time.',{status:503});
      }
    })());
    return;
  }
  if(url.search||!URLS.has(url.pathname))return;
  event.respondWith((async()=>{
    const saved=await (await caches.open(CACHE)).match(url.pathname);
    return saved||fetch(req);
  })());
});

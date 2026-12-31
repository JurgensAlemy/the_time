(() => {
  'use strict';
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).catch(err => {
        console.warn('[The Time PWA] No se pudo preparar el modo sin conexión:', err.message);
      });
    },{once:true});
  }
  const apple=/iPhone|iPad|iPod/i.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  // THE_TIME_IOS_VISUAL_V1: viewport al escribir y navegación estable.
  if(apple){
    const root=document.documentElement;
    root.classList.add('tt-ios-pwa');
    const editable=(el)=>el instanceof HTMLElement&&!el.hasAttribute('disabled')&&
      !el.hasAttribute('readonly')&&(el.isContentEditable||el.matches(
        'textarea,input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]):not([type=image])'
      ));
    const update=()=>{
      const focused=editable(document.activeElement);
      root.classList.toggle('tt-ios-editing',focused);
      const vv=window.visualViewport;
      if(focused&&vv&&Math.abs(vv.scale-1)<0.03&&vv.height>0){
        root.style.setProperty('--tt-visual-height',Math.round(vv.height)+'px');
      }else{
        root.style.removeProperty('--tt-visual-height');
      }
    };
    document.addEventListener('focusin',update);
    document.addEventListener('focusout',()=>requestAnimationFrame(update));
    window.addEventListener('resize',update,{passive:true});
    window.visualViewport?.addEventListener('resize',update,{passive:true});
    window.addEventListener('pageshow',update);
    update();
  }
  const installed=window.navigator.standalone===true||window.matchMedia('(display-mode: standalone)').matches;
  if(!apple||installed||typeof HTMLDialogElement==='undefined')return;
  const key='the-time-ios-guide-v1';
  try{if(localStorage.getItem(key)==='seen')return;}catch{/* Si no hay acceso a almacenamiento, no bloquear. */}
  const addGuide=()=>{
    const d=document.createElement('dialog');
    d.className='tt-install-guide';
    d.setAttribute('aria-labelledby','tt-install-title');
    d.innerHTML=`<div class="tt-install-top">
      <img src="/thetime-pwa/apple-touch-icon.png" alt="" width="48" height="48">
      <div><h2 id="tt-install-title">The Time en tu iPhone</h2><p>Instálala desde Safari</p></div>
      <button type="button" class="tt-install-x" aria-label="Cerrar">×</button>
    </div>
    <ol><li>Abre este sitio en Safari.</li><li>En el menú Compartir, selecciona <b>Añadir a pantalla de inicio</b>.</li><li>Activa Abrir como app web si aparece y toca Añadir.</li></ol>
    <p class="tt-install-note">La versión web usa datos locales y sincronización opcional. JK generativo y su voz, widget y avisos de Android no están disponibles en el iPhone. Conserva copias de seguridad de tus datos.</p>
    <button type="button" class="tt-install-ok">Entendido</button>`;
    document.body.appendChild(d);
    const dismiss=()=>{try{localStorage.setItem(key,'seen');}catch{/* No bloquear */}d.close();};
    d.querySelector('.tt-install-x').addEventListener('click',dismiss);
    d.querySelector('.tt-install-ok').addEventListener('click',dismiss);
    d.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
    d.addEventListener('close',()=>d.remove(),{once:true});
    d.showModal();
  };
  if(document.readyState==='complete')setTimeout(addGuide,800);
  else window.addEventListener('load',()=>setTimeout(addGuide,800),{once:true});
})();

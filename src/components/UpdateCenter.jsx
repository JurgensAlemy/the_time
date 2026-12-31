import { uiT } from '../services/i18n';
import { useEffect, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { RefreshCw, Download, ShieldCheck, CheckCircle2, Smartphone, AlertCircle, Globe } from 'lucide-react';
import release from '../config/release.json';
import { checkAndroidUpdate, checkWebUpdate } from '../services/updateService';
import '../styles/update-center.css';

const brand = registerPlugin('TheTimeBrand');
const android = Capacitor.getPlatform() === 'android';
const meta = name => document.querySelector('meta[name="'+name+'"]')?.content || '';

export default function UpdateCenter() {
  const [version, setVersion] = useState(android ? '' : meta('the-time-version') || release.pwaVersion);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState(null);
  const build = android ? '' : meta('the-time-build');

  useEffect(() => {
    let live = true;
    if (android) CapacitorApp.getInfo().then(info => {
      if (live) setVersion(info.version);
    }).catch(() => {
      if (live) setMessage(uiT('No se pudo leer la versión instalada.'));
    });
    return () => { live = false; };
  }, []);

  async function check() {
    if (busy || !version) return;
    setBusy(true);
    setMessage('');
    setResult(null);
    try {
      if (!android && !build) throw new Error('Esta es una vista de desarrollo. Compila la PWA antes de comprobar actualizaciones.');
      const next = android ? await checkAndroidUpdate(version) : await checkWebUpdate(version, build);
      setResult(next);
    } catch (err) {
      setMessage(err?.name === 'AbortError'
        ? uiT('La consulta demoró demasiado. Revisa tu conexión.')
        : uiT(err?.message || 'No se pudo comprobar la actualización.'));
    } finally { setBusy(false); }
  }

  async function download() {
    if (result?.kind !== 'android' || busy) return;
    setBusy(true);
    setMessage('');
    try { await brand.openUpdateDownload({ version: result.version }); }
    catch { setMessage(uiT('No se pudo abrir la descarga. Entra al portal oficial desde tu navegador: the-time-app-umber.vercel.app/descargar/index.html')); }
    finally { setBusy(false); }
  }

  const PlatformIcon = android ? Smartphone : Globe;
  return (
    <section className="ps-card tt-update-center" aria-busy={busy}>
      <div className="tt-update-heading">
        <span className="tt-update-icon" aria-hidden="true"><RefreshCw size={23} /></span>
        <h3>{uiT('Actualizaciones')}</h3>
      </div>

      <div className="tt-update-version">
        <div className="tt-update-version-top">
          <span className="tt-update-label">{uiT('Versión instalada:')}</span>
          <span className="tt-update-platform"><PlatformIcon size={14} aria-hidden="true" />{android ? 'Android' : 'Web / iPhone'}</span>
        </div>
        <strong className="tt-update-version-number">{version ? 'v' + version : uiT('Comprobando…')}</strong>
      </div>

      <button type="button" className="primary-button full-button tt-update-action" onClick={check} disabled={busy || !version}>
        <RefreshCw size={18} className={busy ? 'tt-update-spin' : ''} aria-hidden="true" />
        {busy ? uiT('Comprobando…') : uiT('Buscar actualización')}
      </button>

      {message && (
        <div className="tt-update-result tt-update-error" role="alert">
          <AlertCircle size={20} aria-hidden="true" /><p>{message}</p>
        </div>
      )}

      {result?.kind === 'current' && (
        <div className="tt-update-result tt-update-current" role="status">
          <CheckCircle2 size={21} aria-hidden="true" />
          <p>{uiT('No hay una actualización más reciente disponible.')}</p>
        </div>
      )}

      {result?.kind === 'android' && (
        <div className="tt-update-result tt-update-available" role="status">
          <div className="tt-update-result-title"><Download size={20} aria-hidden="true" /><h4>{uiT('Disponible: v')}{result.version}</h4></div>
          <p>{uiT('Descarga: ')}{(result.size / 1024 / 1024).toFixed(0)}{uiT(' MB. Guarda un respaldo antes de instalar.')}</p>
          <button className="primary-button full-button tt-update-action" type="button" disabled={busy} onClick={download}><Download size={18} aria-hidden="true" />{uiT('Descargar actualización')}</button>
          <p>{uiT('Abre el APK descargado y acepta Actualizar. Si Android indica una firma incompatible, no desinstales.')}</p>
        </div>
      )}

      {result?.kind === 'web' && (
        <div className="tt-update-result tt-update-available" role="status">
          <div className="tt-update-result-title"><RefreshCw size={20} aria-hidden="true" /><h4>{uiT('Hay una actualización web disponible')}</h4></div>
          <p>{uiT('Guarda tus cambios, cierra The Time y todas sus pestañas. Vuelve a abrirla con conexión. Puede ser necesario repetirlo una vez mientras el navegador prepara los archivos.')}</p>
        </div>
      )}

      <div className="tt-update-protection">
        <span className="tt-update-protection-icon" aria-hidden="true"><ShieldCheck size={22} /></span>
        <div>
          <h4>{uiT('Tus datos')}</h4>
          <p>{uiT('La actualización no requiere borrar la aplicación ni sus datos. Conserva una copia de seguridad desde Ajustes antes de instalar una nueva versión. Esta consulta necesita internet.')}</p>
        </div>
      </div>
    </section>
  );
}

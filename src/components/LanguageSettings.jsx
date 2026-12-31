import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Languages, Check } from 'lucide-react';
import { uiLanguage, uiT, setUiLanguage } from '../services/i18n';
import { saveJKPreferences } from '../services/jkMemoryService';

export default function LanguageSettings() {
  const original = uiLanguage();
  const [selected, setSelected] = useState(original);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function apply() {
    if (busy || selected === original) return;
    setBusy(true); setError('');
    try {
      setUiLanguage(selected);
      try {
        if (Capacitor.getPlatform() === 'android') await saveJKPreferences({ language: selected });
      } catch (e) {
        setUiLanguage(original);
        throw e;
      }
      document.documentElement.lang = selected;
      window.location.reload();
    } catch {
      setError(uiT('No se pudo guardar el idioma. Inténtalo de nuevo.'));
      setBusy(false);
    }
  }
  return (
    <section className="ps-card">
      <div className="ps-heading"><Languages size={22} /><h3>{uiT('Idioma de la aplicación')}</h3></div>
      <p className="ps-description">{uiT('Selecciona el idioma de la interfaz. Tus datos se conservarán.')}</p>
      <div role="group" aria-label={uiT('Idioma de la aplicación')} className="ps-menu-card">
        {[['es','Español'],['en','English']].map(([value,label]) => (
          <button type="button" className="ps-menu-item" key={value} onClick={()=>setSelected(value)} disabled={busy} aria-pressed={selected===value}>
            <div className="ps-menu-info"><strong lang={value}>{label}</strong>{original===value && <span>{uiT('Idioma actual')}</span>}</div>
            {selected===value && <Check size={22} style={{color:'var(--primary)'}} />}
          </button>
        ))}
      </div>
      {Capacitor.getPlatform()==='android' && <p className="ps-description">{uiT('El cambio también selecciona el idioma de JK en Android. Puedes modificarlo desde su configuración.')}</p>}
      {error && <p role="alert">{error}</p>}
      <button type="button" className="primary-button full-button" disabled={busy || selected===original} onClick={apply}>{busy ? uiT('Aplicando...') : uiT('Aplicar idioma')}</button>
    </section>
  );
}

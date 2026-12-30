import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ShieldCheck, Download, FolderOpen, FileLock2, ChevronRight, RotateCcw, CheckCircle, LoaderCircle } from 'lucide-react';
import { createBackup, prepareRestore, verifyBackup } from '../services/backupService';
import { protect, readCopy, checkDownload } from '../services/protectedBackup';
import { formatBytes } from '../services/storageService';
import '../styles/backups.css';

import { saveAndroidCopy, pickAndroidCopy, reconcileAlarms } from '../services/androidBackup';

const android = Capacitor.getPlatform() === 'android';
const destination = android ? 'Este dispositivo Android' : location.origin;
const externalKey = 'thetime-external-declared';
function externalDate() {
  try { return localStorage.getItem(externalKey); } catch { return null; }
}
const stamp = 'thetime-last-verified';
const date = value => new Date(value).toLocaleString('es-PE');
function lastDate() {
  try { return localStorage.getItem(stamp); } catch { return null; }
}

function CopyPicker({ inputRef, title, hint }) {
  const [file, setFile] = useState(null);
  const Icon = file ? FileLock2 : FolderOpen;
  return (
    <label className="tt-picker">
      <span>{title}</span>
      <span className="tt-picker-row">
        <Icon size={22} aria-hidden="true" />
        <span className="tt-picker-copy" aria-live="polite">
          <b>{file ? file.name : 'Elegir archivo'}</b>
          <small>{file ? formatBytes(file.size) + ' · Cambiar archivo' : hint}</small>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
        <input type="file" ref={inputRef} accept=".thetime" aria-label={title}
          onChange={event => setFile(event.currentTarget.files?.[0] ?? null)} />
      </span>
    </label>
  );
}

function Details({ info, size }) {
  return <div className="tt-copy-info">
    <strong>{info.records} registros · {formatBytes(size)}</strong>
    <span>{date(info.createdAt)}</span>
    <span>Fotos · {info.photos} ({formatBytes(info.photoBytes)})</span>
    <span>Perfil · {info.profile ? 'Detectado' : 'Ausente'}</span>
    <span>Archivo · {info.archivedEvents} actividades y {info.archivedCycles} ciclos</span>
    <details><summary>Ver las {info.tables.length} tablas</summary>
      {info.tables.map(t => <div key={t.name}>{t.name} · {t.count}</div>)}
    </details>
  </div>;
}

export default function BackupManager({ theme, onBusy }) {
  const [last, setLast] = useState(lastDate);
  const [external, setExternal] = useState(externalDate);
  const [selected, setSelected] = useState(null);
  const [alarms, setAlarms] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [stage, setStage] = useState('home');
  const [plan, setPlan] = useState(null);
  const [download, setDownload] = useState(null);
  const [word, setWord] = useState('');
  const [notice, setNotice] = useState('');
  const dialog = useRef(null);
  const complete = notice === 'done' || notice === 'theme';
  useEffect(() => {
    if (!notice) return;
    const node = dialog.current;
    if (!node.open) node.showModal();
    node.querySelector('button:not(:disabled)')?.focus();
  }, [notice]);
  const pass = useRef(null);
  const repeat = useRef(null);
  const source = useRef(null);
  const proof = useRef(null);
  const running = useRef(false);
  useEffect(() => () => {
    if (download) URL.revokeObjectURL(download.url);
  }, [download]);

  function reset(next) {
    setSelected(null); setAlarms('');
    setStage(next); setPlan(null); setDownload(null);
    setWord(''); setMessage(''); setError('');
  }

  async function run(task) {
    if (running.current) return;
    running.current = true;
    setError(''); setMessage('Procesando en este dispositivo…');
    setBusy(true); onBusy(true);
    try { await task(); }
    catch (e) {
      setMessage('');
      setError(e.name === 'Error' ? e.message : 'No se pudo completar la operación. Revisa el archivo y el espacio disponible.');
    } finally {
      running.current = false;
      setBusy(false); onBusy(false);
    }
  }

  async function chooseFile() {
    const file = await pickAndroidCopy();
    setSelected(file);
    setMessage(file ? 'Archivo seleccionado · ' + formatBytes(file.size) : 'Selección cancelada.');
  }
  async function saveFile() {
    setSelected(null);
    const saved = await saveAndroidCopy(download.file, download.name);
    setMessage(saved ? 'Archivo guardado. Vuelve a elegirlo para comprobar su contenido.' : 'Guardado cancelado.');
  }
  function recordExternal() {
    try {
      localStorage.setItem(externalKey, last);
      setExternal(last);
      setMessage('Confirmación manual registrada. Conserva la contraseña aparte.');
    } catch { setError('No se pudo guardar la fecha en este dispositivo.'); }
  }

  async function inspect() {
    const file = android ? selected : source.current.files[0];
    if (!file) throw new Error('Elige tu archivo .thetime.');
    const opened = await readCopy(file, pass.current.value);
    const prepared = await prepareRestore(opened.file);
    setSelected(null);
    const sameTheme = !opened.theme || theme === opened.theme;
    setPlan({ ...prepared, size: file.size, theme: opened.theme, encrypted: opened.encrypted });
    setStage(prepared.identical ? 'same' : 'preview');
    setMessage(prepared.identical
      ? (sameTheme ? 'Los datos ya coinciden. No se hizo ningún cambio.' : 'Los registros coinciden. Puedes cambiar el tema desde Apariencia.')
      : 'Respaldo comprobado. Todavía no se ha reemplazado nada.');
  }

  async function generate() {
    const secret = pass.current.value;
    if (secret !== repeat.current.value) throw new Error('Las contraseñas no coinciden.');
    const copy = plan ? plan.prior : await createBackup();
    const file = await protect(copy.file, secret, theme);
    const decoded = await readCopy(file, secret);
    const verified = await verifyBackup(decoded.file);
    if (verified.fingerprint !== copy.summary.fingerprint) throw new Error('No se pudo verificar la copia.');
    setDownload({
      file, info: verified, url: URL.createObjectURL(file),
      name: (plan ? 'Previa-' : '') + copy.filename
    });
    setSelected(null);
    setStage('download');
    setMessage('Copia cifrada lista. Guárdala y selecciona el archivo guardado para verificarlo.');
  }

  async function validate() {
    const saved = android ? selected : proof.current.files[0];
    await checkDownload(saved, download.file);
    const opened = await readCopy(saved, pass.current.value);
    const checked = await verifyBackup(opened.file);
    if (!opened.encrypted || checked.fingerprint !== download.info.fingerprint) {
      throw new Error('La descarga no coincide con la copia preparada.');
    }
    setSelected(null);
    if (plan) {
      await plan.validatePrior(opened.file);
      setPlan({ ...plan, verifiedPrior: opened.file });
      setStage('confirm');
      setMessage('Copia preventiva verificada.');
    } else {
      const when = download.info.createdAt;
      setLast(when);
      try { localStorage.setItem(stamp, when); } catch {
        setMessage('Copia verificada. No se pudo guardar la fecha en este dispositivo.');
        setStage('done'); return;
      }
      setStage('done'); setMessage('Copia verificada. Guarda una copia en tu PC o en un USB separado del celular. Conserva la contraseña aparte.');
    }
  }

  function dismiss() {
    if (running.current || complete) return;
    dialog.current.close();
    setNotice('');
    setWord('');
    setMessage('No se modificaron tus datos.');
  }

  async function restore() {
    if (notice !== 'ask' || word !== 'RESTAURAR' || !plan?.verifiedPrior) return;
    setNotice('working');
    try { await plan.commit(plan.verifiedPrior, word); }
    catch (e) {
      dialog.current.close();
      setNotice('');
      reset('home');
      throw e;
    }
    if (android) {
      try { setAlarms(await reconcileAlarms()); }
      catch { setAlarms('Datos recuperados. No se pudieron verificar los avisos. Revisa los recordatorios.'); }
    }
    let result = 'done';
    if (plan.theme) {
      try { localStorage.setItem('thetime-theme', plan.theme); }
      catch { result = 'theme'; }
    }
    setMessage('');
    setNotice(result);
  }

  return <section className="ps-card tt-copy" aria-busy={busy}>
    <div className="ps-heading"><ShieldCheck /><h3>Copias de seguridad</h3></div>
    <p>Última copia verificada aquí<br /><strong>{last ? date(last) : 'Sin copias verificadas'}</strong></p>
    <fieldset disabled={busy} key={stage}>
      {(stage === 'home' || stage === 'done') && <div className="tt-copy-info">
        <strong>En caso de pérdida o robo</strong>
        <span>
          Guarda tu copia cifrada en Google Drive, en tu chat personal
          de WhatsApp, en una PC o en un USB. Así podrás recuperar tus
          recuerdos si pierdes tu celular o te lo roban.
          Conserva la contraseña en un lugar seguro y separado.
        </span>
        <small>{external ? 'Última copia fuera del celular según tu confirmación · ' + date(external) : 'Aún no has confirmado una copia fuera del celular.'}</small>
        {external && Date.now() - Date.parse(external) >= 604800000 && <b>Han pasado 7 días o más. Actualiza la copia externa.</b>}
        {last && last !== external && <button type="button" className="outline" onClick={recordExternal}>Ya guardé mi copia fuera del celular</button>}
      </div>}
      {stage === 'home' && <>
        <p>Guarda los datos de TheTimeDB, las fotos, las cartas y el tema en un archivo cifrado. Hasta 64 MiB antes del cifrado.</p>
        <button type="button" onClick={() => reset('create')}><Download size={18} /> Crear copia</button>
        <button className="outline" type="button" onClick={() => reset('open')}><FolderOpen size={18} /> Revisar o restaurar</button>
        {android && <button type="button" className="outline" onClick={() => run(async () => {
          setMessage(await reconcileAlarms(true));
        })}>Reintentar avisos pendientes</button>}
      </>}
      {stage === 'open' && <>
        <p>Destino · {destination}. {!android && 'Cierra las otras pestañas de The Time.'} Usa solo archivos propios.</p>
        {android ? <button type="button" className="outline" onClick={() => run(chooseFile)}><FolderOpen size={18} />{selected ? 'Cambiar archivo' : 'Elegir archivo .thetime'}</button> :
          <CopyPicker inputRef={source} title="Respaldo" hint="Selecciona una copia .thetime" />}
        <label>Contraseña de la copia<input type="password" ref={pass} autoComplete="off" /></label>
        <p>Si tu copia es de la versión anterior sin cifrar, deja la contraseña en blanco.</p>
        <button type="button" onClick={() => run(inspect)}>Comprobar archivo</button>
      </>}
      {plan && <>
        <strong>Respaldo elegido · {plan.encrypted ? 'Cifrado' : 'Sin cifrar'}</strong>
        <Details info={plan.incoming} size={plan.size} />
        <p>Destino · {destination} · {plan.prior.summary.records} registros</p>
      </>}
      {stage === 'preview' && <>
        <p>Para continuar, protege una copia preventiva de los datos actuales. El respaldo elegido reemplazará todos los registros del destino.</p>
        <button type="button" onClick={() => { setStage('prior'); setMessage(''); }}>Preparar copia preventiva</button>
      </>}
      {(stage === 'create' || stage === 'prior') && <>
        <strong>{plan ? 'Copia preventiva del destino' : 'Nueva copia cifrada'}</strong>
        <p>Usa al menos 12 caracteres. Si pierdes la contraseña, no podrás recuperar esta copia.</p>
        <label>Nueva contraseña<input type="password" autoComplete="new-password" ref={pass} /></label>
        <label>Repite la contraseña<input type="password" autoComplete="new-password" ref={repeat} /></label>
        <button type="button" onClick={() => run(generate)}>Generar copia cifrada</button>
      </>}
      {stage === 'download' && <>
        {!plan && <Details info={download.info} size={download.file.size} />}
        {android ? <>
          <p>{download.name} · {formatBytes(download.file.size)}</p>
          <button type="button" onClick={() => run(saveFile)}><Download size={18} /> Guardar {plan ? 'copia preventiva' : 'copia'} en Android</button>
          <button type="button" className="outline" onClick={() => run(chooseFile)}><FolderOpen size={18} /> {selected ? 'Cambiar archivo' : 'Elegir archivo guardado'}</button>
        </> : <>
          <a href={download.url} download={download.name}><Download size={18} /> Descargar {plan ? 'copia preventiva' : 'copia'}</a>
          <CopyPicker inputRef={proof} title="Verificar archivo descargado"
            hint={'.thetime · ' + formatBytes(download.file.size)} />
        </>}
        <label>Contraseña del archivo guardado<input type="password" ref={pass} autoComplete="off" /></label>
        <button type="button" className="outline" onClick={() => run(validate)}>Verificar archivo</button>
      </>}
      {stage === 'confirm' && <>
        <p>Se reemplazarán las 15 tablas. Se perderán los cambios posteriores al respaldo elegido. Conserva la copia preventiva.</p>
        <label>Escribe RESTAURAR<input value={word} autoComplete="off" onChange={e => setWord(e.target.value)} /></label>
        <button className="danger" type="button" disabled={word !== 'RESTAURAR'} onClick={() => setNotice('ask')}>Revisar restauración</button>
      </>}
      {stage !== 'home' && <button type="button" className="outline" onClick={() => reset('home')}>
        {['done', 'same'].includes(stage) ? 'Volver' : 'Cancelar'}
      </button>}
    </fieldset>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
    {notice && plan && (
      <dialog ref={dialog} className="tt-restore" aria-labelledby="tt-restore-title"
        aria-describedby="tt-restore-info"
        onCancel={e => { e.preventDefault(); if (notice === 'ask') dismiss(); }}>
        <div className="tt-restore-body">
          <span className="tt-restore-icon" aria-hidden="true">
            {complete ? <CheckCircle size={28} /> : notice === 'working'
              ? <LoaderCircle size={28} /> : <RotateCcw size={26} />}
          </span>
          <h3 id="tt-restore-title">{complete ? 'Copia restaurada' :
            notice === 'working' ? 'Restaurando tus datos…' : '¿Restaurar esta copia?'}</h3>
          {notice === 'ask' ? <>
            <p id="tt-restore-info">Los datos de este dispositivo se reemplazarán por los del {date(plan.incoming.createdAt)}. Los cambios posteriores quedarán solo en tu copia preventiva.</p>
            <div className="tt-restore-counts">
              <div>Ahora<b>{plan.prior.summary.records}</b>registros</div>
              <ChevronRight size={20} aria-hidden="true" />
              <div>Al restaurar<b>{plan.incoming.records}</b>registros</div>
            </div>
            {android && <p>Se quitarán los avisos anteriores de The Time del panel y se intentarán reprogramar los futuros que figuren en el respaldo. Revisa las repeticiones y el sonido al terminar.</p>}
            <small>Destino · {destination}</small>
            <div className="tt-restore-actions">
              <button className="outline" type="button" onClick={dismiss}>Cancelar</button>
              <button className="tt-replace" type="button" onClick={() => run(restore)}>Restaurar copia</button>
            </div>
          </> : complete ? <>
            <p id="tt-restore-info">Se recuperaron y verificaron {plan.incoming.records} registros. The Time se recargará para mostrar tus datos.</p>
            {alarms && <p>{alarms}</p>}
            {notice === 'theme' && <p>Ajusta el tema manualmente en Apariencia.</p>}
            <button type="button" onClick={() => window.location.reload()}>Abrir The Time</button>
          </> : <p id="tt-restore-info">Mantén esta pestaña abierta mientras verificamos la copia.</p>}
        </div>
      </dialog>
    )}
  </section>;
}

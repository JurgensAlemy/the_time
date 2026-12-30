import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  HardDrive, CalendarDays, NotebookPen,
  Heart, GraduationCap, Bell, Settings,
  RefreshCw, Database, ShieldCheck, AlertCircle,
  Trash2, Images
} from 'lucide-react';

import {
  getStorageOverview,
  formatBytes
} from '../services/storageService';

import {
  getNotificationCleanupPreview,
  cleanNotificationHistory
} from '../services/notificationCleanupService';

import {
  getPhotoOptimizationPreview,
  optimizeStoredPhotos
} from '../services/photoOptimizationService';

import ArchiveManager from './ArchiveManager';

import '../styles/storage-manager.css';

const groups = [
  {
    name: 'Agenda y actividades',
    icon: CalendarDays,
    color: '#8b7cf6',
    tables: [
      'events', 'reminders',
      'recurringEvents', 'recurrenceExceptions'
    ]
  },
  {
    name: 'Notas personales',
    icon: NotebookPen,
    color: '#fbbf24',
    tables: ['notes']
  },
  {
    name: 'Espacio especial',
    icon: Heart,
    color: '#f472b6',
    tables: ['moments', 'wishes', 'specialDates', 'letters']
  },
  {
    name: 'Mis estudios',
    icon: GraduationCap,
    color: '#60a5fa',
    tables: ['cycles', 'courses', 'schedules', 'academicTasks']
  },
  {
    name: 'Notificaciones',
    icon: Bell,
    color: '#34d399',
    tables: ['notifications']
  },
  {
    name: 'Configuración',
    icon: Settings,
    color: '#94a3b8',
    tables: ['settings']
  }
];

export default function StorageManager() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [cleanupDays, setCleanupDays] = useState('30');
  const [cleanupPreview, setCleanupPreview] = useState(null);
  const [cleanupLoading, setCleanupLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const [showCleanupConfirm, setShowCleanupConfirm] = useState(false);
  const [cleanupMessage, setCleanupMessage] = useState('');
  const [cleanupError, setCleanupError] = useState('');

  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [showPhotoConfirm, setShowPhotoConfirm] = useState(false);
  const [photoMessage, setPhotoMessage] = useState('');
  const [photoError, setPhotoError] = useState('');

  async function loadStorage() {
    setLoading(true);
    setError('');

    try {
      const result = await getStorageOverview();
      setOverview(result);
    } catch (err) {
      console.error('Error de almacenamiento:', err);
      setError('No se pudo calcular el almacenamiento.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStorage();
  }, []);

  useEffect(() => {
    let active = true;

    setCleanupLoading(true);
    setCleanupPreview(null);
    setCleanupError('');

    getNotificationCleanupPreview(cleanupDays)
      .then(result => {
        if (active) setCleanupPreview(result);
      })
      .catch(error => {
        console.error(error);

        if (active) {
          setCleanupError(
            'No se pudo analizar el historial.'
          );
        }
      })
      .finally(() => {
        if (active) setCleanupLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cleanupDays, overview]);

  async function handleCleanHistory() {
    if (
      cleaning ||
      cleanupLoading ||
      !showCleanupConfirm ||
      !cleanupPreview?.count
    ) return;

    setCleaning(true);
    setCleanupMessage('');
    setCleanupError('');

    try {
      const deleted = await cleanNotificationHistory(
        cleanupDays
      );

      setShowCleanupConfirm(false);

      setCleanupMessage(
        `${deleted} registros eliminados correctamente.`
      );

      await loadStorage();

    } catch (error) {
      console.error(error);

      setCleanupError(
        'No se pudo completar la limpieza.'
      );
    } finally {
      setCleaning(false);
    }
  }


  async function analyzePhotos() {
    if (photoLoading || optimizing) return;

    setPhotoLoading(true);
    setPhotoPreview(null);
    setShowPhotoConfirm(false);
    setPhotoError('');
    setPhotoMessage('');

    try {
      const result = await getPhotoOptimizationPreview();
      setPhotoPreview(result);
    } catch (error) {
      console.error(error);

      setPhotoError(
        'No se pudieron analizar las fotografías.'
      );
    } finally {
      setPhotoLoading(false);
    }
  }

  async function handleOptimizePhotos() {
    if (
      optimizing ||
      photoLoading ||
      !showPhotoConfirm ||
      !photoPreview?.count
    ) return;

    setOptimizing(true);
    setPhotoError('');
    setPhotoMessage('');

    try {
      const result = await optimizeStoredPhotos(
        photoPreview.candidates
      );

      setShowPhotoConfirm(false);
      setPhotoPreview(null);

      setPhotoMessage(
        `${result.optimizedCount} fotografías optimizadas. ` +
        `Ahorro: ${formatBytes(result.savedBytes)}. ` +
        `${result.skipped} omitidas y ${result.failed} con errores.`
      );

      await loadStorage();

      const updatedPreview =
        await getPhotoOptimizationPreview();

      setPhotoPreview(updatedPreview);

    } catch (error) {
      console.error(error);

      setPhotoError(
        'No se pudo completar la optimización o actualizar el análisis.'
      );
    } finally {
      setOptimizing(false);
    }
  }


  const modules = groups.map(group => {
    const tables = overview?.tables.filter(
      table => group.tables.includes(table.table)
    ) || [];

    const bytes = tables.reduce(
      (total, table) => total + table.bytes, 0
    );

    const count = tables.reduce(
      (total, table) => total + table.count, 0
    );

    return {
      ...group,
      bytes,
      count,
      percentage: overview?.totalBytes
        ? (bytes / overview.totalBytes) * 100
        : 0
    };
  });

  return (
    <motion.div
      className="sm-container"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <section className="sm-hero">
        <div className="sm-hero-header">
          <div className="sm-main-icon">
            <HardDrive size={25} />
          </div>

          <button
            type="button"
            className={`sm-refresh ${loading ? 'loading' : ''}`}
            onClick={loadStorage}
            disabled={loading}
            aria-label="Actualizar almacenamiento"
          >
            <RefreshCw size={19} />
          </button>
        </div>

        <span className="sm-eyebrow">
          ALMACENAMIENTO LOCAL
        </span>

        <h2>
          {loading
            ? 'Calculando...'
            : overview
              ? formatBytes(overview.totalBytes)
              : 'No disponible'}
        </h2>

        <p>Espacio estimado de tus datos personales.</p>

        {overview && (
          <>
            <div className="sm-distribution">
              {modules.map(module => (
                <div
                  key={module.name}
                  style={{
                    width: `${module.percentage}%`,
                    background: module.color
                  }}
                />
              ))}
            </div>

            <div className="sm-hero-footer">
              <span>
                <Database size={15} />
                {overview.totalRecords} registros
              </span>

              <span>
                {overview.tables.length} tablas
              </span>
            </div>
          </>
        )}
      </section>

      {error && (
        <div className="sm-error" role="alert">
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {overview && (
        <section className="sm-section">
          <div className="sm-section-heading">
            <h3>Distribución por módulos</h3>
            <p>Conoce cómo se utiliza tu almacenamiento.</p>
          </div>

          <div className="sm-module-list">
            {modules.map(module => {
              const Icon = module.icon;

              return (
                <div
                  key={module.name}
                  className="sm-module"
                  style={{ '--module-color': module.color }}
                >
                  <div className="sm-module-header">
                    <div className="sm-module-icon">
                      <Icon size={21} />
                    </div>

                    <div className="sm-module-info">
                      <strong>{module.name}</strong>
                      <span>{module.count} registros</span>
                    </div>

                    <div className="sm-module-size">
                      <strong>
                        {formatBytes(module.bytes)}
                      </strong>
                      <span>
                        {module.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <div className="sm-module-track">
                    <div
                      style={{
                        width: `${module.percentage}%`
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="sm-section">
        <div className="sm-section-heading">
          <h3>Limpieza de almacenamiento</h3>
          <p>Libera espacio de forma segura.</p>
        </div>

        <div className="sm-cleanup-card">
          <div className="sm-cleanup-header">
            <div className="sm-cleanup-icon">
              <Trash2 size={23} />
            </div>

            <div>
              <strong>Historial de notificaciones</strong>
              <p>Elimina registros que ya no necesitas.</p>
            </div>
          </div>

          <div className="sm-cleanup-field">
            <span>Periodo de limpieza</span>

            <div className="sm-period-options">
              {[
                { value: '7', label: '7 días' },
                { value: '30', label: '30 días' },
                { value: '90', label: '90 días' },
                { value: 'all', label: 'Todo' }
              ].map(option => (
                <button
                  key={option.value}
                  type="button"
                  className={`sm-period-button ${cleanupDays === option.value ? 'active' : ''
                    }`}
                  aria-pressed={cleanupDays === option.value}
                  disabled={cleaning || showCleanupConfirm}
                  onClick={() => {
                    setCleanupDays(option.value);
                    setCleanupMessage('');
                    setShowCleanupConfirm(false);
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <small>
              {cleanupDays === 'all'
                ? 'Todo el historial elegible.'
                : `Registros de hace más de ${cleanupDays} días.`}
            </small>
          </div>

          <div className="sm-cleanup-stats">
            <div>
              <span>Registros eliminables</span>
              <strong>
                {cleanupLoading
                  ? '...'
                  : cleanupPreview?.count ?? '—'}
              </strong>
            </div>

            <div>
              <span>Espacio recuperable</span>
              <strong>
                {cleanupLoading || !cleanupPreview
                  ? '...'
                  : formatBytes(cleanupPreview.bytes)}
              </strong>
            </div>
          </div>

          <div className="sm-cleanup-safe">
            <ShieldCheck size={20} />
            <p>
              Tus recordatorios programados y
              notificaciones sin leer están protegidos.
            </p>
          </div>

          {!showCleanupConfirm ? (
            <button
              type="button"
              className="sm-cleanup-button"
              disabled={
                cleanupLoading ||
                loading ||
                cleaning ||
                !cleanupPreview?.count
              }
              onClick={() => {
                setCleanupMessage('');
                setShowCleanupConfirm(true);
              }}
            >
              <Trash2 size={18} />
              Limpiar historial
            </button>
          ) : (
            <div className="sm-cleanup-confirm">
              <strong>¿Confirmar limpieza?</strong>

              <p>
                Se eliminarán hasta {cleanupPreview?.count ?? 0}
                {' '}registros del historial.
                Esta acción no se puede deshacer.
              </p>

              <div className="sm-cleanup-actions">
                <button
                  type="button"
                  className="sm-cleanup-cancel"
                  disabled={cleaning}
                  onClick={() => setShowCleanupConfirm(false)}
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  className="sm-cleanup-button"
                  disabled={
                    cleaning ||
                    cleanupLoading ||
                    loading ||
                    !cleanupPreview?.count
                  }
                  onClick={handleCleanHistory}
                >
                  {cleaning ? 'Limpiando...' : 'Eliminar'}
                </button>
              </div>
            </div>
          )}

          {cleanupMessage && (
            <p className="sm-cleanup-success" role="status">
              {cleanupMessage}
            </p>
          )}

          {cleanupError && (
            <p className="sm-cleanup-error" role="alert">
              {cleanupError}
            </p>
          )}
        </div>
      </section>


      <section className="sm-section">
        <div className="sm-section-heading">
          <h3>Optimización de fotografías</h3>
          <p>Administra el espacio de tus recuerdos.</p>
        </div>

        <div className="sm-cleanup-card">
          <div className="sm-cleanup-header">
            <div className="sm-cleanup-icon">
              <Images size={23} />
            </div>

            <div>
              <strong>Fotografías de momentos</strong>
              <p>Identifica imágenes que ocupan espacio innecesario.</p>
            </div>
          </div>

          <button
            type="button"
            className="sm-period-button active"
            disabled={
              photoLoading ||
              optimizing ||
              showPhotoConfirm ||
              loading ||
              cleaning
            }
            onClick={analyzePhotos}
          >
            {photoLoading
              ? 'Analizando fotografías...'
              : 'Analizar fotografías'}
          </button>

          {photoPreview && (
            <>
              <div className="sm-cleanup-stats">
                <div>
                  <span>Fotografías guardadas</span>
                  <strong>
                    {photoPreview.totalPhotos}
                  </strong>
                </div>

                <div>
                  <span>Espacio ocupado</span>
                  <strong>
                    {formatBytes(photoPreview.totalBytes)}
                  </strong>
                </div>

                <div>
                  <span>Fotos optimizables</span>
                  <strong>
                    {photoPreview.count}
                  </strong>
                </div>

                <div>
                  <span>Ahorro estimado</span>
                  <strong>
                    {formatBytes(photoPreview.bytes)}
                  </strong>
                </div>
              </div>

              {photoPreview.failed > 0 && (
                <p className="sm-cleanup-error">
                  {photoPreview.failed} fotografías
                  no pudieron analizarse.
                </p>
              )}

              {photoPreview.count === 0 && (
                <p className="sm-cleanup-success">
                  No se encontraron fotografías
                  que cumplan los criterios de optimización.
                </p>
              )}

              <div className="sm-cleanup-safe">
                <ShieldCheck size={20} />

                <p>
                  Tus recuerdos, títulos, fechas y
                  descripciones se conservarán.
                  Las fotografías ya optimizadas
                  no se volverán a comprimir.
                </p>
              </div>

              {!showPhotoConfirm ? (
                <button
                  type="button"
                  className="sm-period-button active"
                  disabled={
                    optimizing ||
                    photoLoading ||
                    loading ||
                    cleaning ||
                    !photoPreview.count
                  }
                  onClick={() => {
                    setPhotoMessage('');
                    setShowPhotoConfirm(true);
                  }}
                >
                  Optimizar fotografías
                </button>
              ) : (
                <div className="sm-cleanup-confirm">
                  <strong>
                    ¿Optimizar fotografías?
                  </strong>

                  <p>
                    Se optimizarán hasta{' '}
                    {photoPreview.count} fotografías,
                    con un ahorro estimado de{' '}
                    {formatBytes(photoPreview.bytes)}.
                  </p>

                  <p>
                    La resolución y calidad pueden
                    reducirse. Esta acción no se
                    puede deshacer sin un respaldo.
                  </p>

                  <div className="sm-cleanup-actions">
                    <button
                      type="button"
                      className="sm-cleanup-cancel"
                      disabled={optimizing}
                      onClick={() =>
                        setShowPhotoConfirm(false)
                      }
                    >
                      Cancelar
                    </button>

                    <button
                      type="button"
                      className="sm-period-button active"
                      disabled={
                        optimizing ||
                        photoLoading ||
                        loading ||
                        cleaning
                      }
                      onClick={handleOptimizePhotos}
                    >
                      {optimizing
                        ? 'Optimizando...'
                        : 'Confirmar'}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {photoMessage && (
            <p className="sm-cleanup-success" role="status">
              {photoMessage}
            </p>
          )}

          {photoError && (
            <p className="sm-cleanup-error" role="alert">
              {photoError}
            </p>
          )}
        </div>
      </section>

      <ArchiveManager
        onStorageChanged={loadStorage}
        refreshKey={overview?.calculatedAt}
        disabled={loading || cleaning || optimizing}
      />

      <div className="sm-privacy">
        <ShieldCheck size={24} />

        <div>
          <strong>Tus datos están contigo</strong>
          <p>
            Este análisis se realiza directamente en tu
            dispositivo, sin enviar información a internet.
          </p>
        </div>
      </div>

      {overview && (
        <p className="sm-updated">
          Último análisis:{' '}
          {new Date(overview.calculatedAt).toLocaleString('es-PE')}
        </p>
      )}
    </motion.div>
  );
}
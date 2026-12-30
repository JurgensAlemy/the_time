import { useEffect, useState, useRef } from 'react';

import {
    Archive,
    ArchiveRestore,
    ShieldCheck,
    CalendarDays,
    GraduationCap,
    RefreshCw
} from 'lucide-react';

import {
    getArchivePreview,
    archiveOldData,
    getArchivedData,
    restoreArchivedEvent,
    restoreArchivedCycle
} from '../services/archiveService';

import { formatBytes } from '../services/storageService';

function formatDate(date) {
    if (!date) return 'Sin fecha';

    return new Date(
        date.length === 10
            ? `${date}T12:00:00`
            : date
    ).toLocaleDateString('es-PE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });
}

export default function ArchiveManager({
    onStorageChanged,
    refreshKey,
    disabled = false
}) {
    const [months, setMonths] = useState(6);
    const [preview, setPreview] = useState(null);

    const [archived, setArchived] = useState({
        events: [],
        cycles: []
    });

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [revision, setRevision] = useState(0);

    const [showConfirm, setShowConfirm] = useState(false);
    const [showArchived, setShowArchived] = useState(false);
    const [restoreTarget, setRestoreTarget] = useState(null);

    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [warning, setWarning] = useState('');

    const operationRef = useRef(false);

    useEffect(() => {
        let active = true;

        setLoading(true);
        setPreview(null);
        setShowConfirm(false);
        setError('');

        Promise.all([
            getArchivePreview(months),
            getArchivedData()
        ])
            .then(([previewResult, archivedResult]) => {
                if (!active) return;

                setPreview(previewResult);
                setArchived(archivedResult);
            })
            .catch(error => {
                console.error(error);

                if (active) {
                    setError(
                        'No se pudo actualizar el archivo personal.'
                    );
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };

    }, [months, revision, refreshKey]);

    const locked = disabled || loading || busy;

    const archivedCount =
        archived.events.length +
        archived.cycles.length;

    async function handleArchive() {
        if (
            locked ||
            operationRef.current ||
            !showConfirm ||
            !preview?.totalCount
        ) return;

        operationRef.current = true;

        setBusy(true);
        setMessage('');
        setError('');
        setWarning('');

        try {
            const result = await archiveOldData(
                months,
                preview
            );

            setShowConfirm(false);

            setMessage(
                `${result.totalCount} registros archivados correctamente.`
            );

            if (result.notificationErrors > 0) {
                setWarning(
                    'La información fue archivada, pero algunos recordatorios no pudieron cancelarse.'
                );
            }

            setShowArchived(true);

            try {
                await onStorageChanged?.();
            } catch (refreshError) {
                console.error(refreshError);
            }

        } catch (error) {
            console.error(error);

            setWarning(
                error.message ||
                'No se pudo completar el archivado.'
            );

        } finally {
            setShowConfirm(false);
            setRevision(value => value + 1);
            setBusy(false);
            operationRef.current = false;
        }
    }

    async function handleRestore() {
        if (
            locked ||
            operationRef.current ||
            !restoreTarget
        ) return;

        operationRef.current = true;

        setBusy(true);
        setMessage('');
        setError('');
        setWarning('');

        try {
            if (restoreTarget.type === 'event') {
                await restoreArchivedEvent(
                    restoreTarget.item.id
                );

                setMessage(
                    'Actividad restaurada correctamente.'
                );

            } else {
                const result = await restoreArchivedCycle(
                    restoreTarget.item.id
                );

                setMessage(
                    `Ciclo restaurado junto con ${result.restoredEvents} actividades académicas.`
                );
            }

            setRestoreTarget(null);

            try {
                await onStorageChanged?.();
            } catch (refreshError) {
                console.error(refreshError);
            }

        } catch (error) {
            console.error(error);

            setWarning(
                error.message ||
                'No se pudo restaurar la información.'
            );

        } finally {
            setRestoreTarget(null);
            setRevision(value => value + 1);
            setBusy(false);
            operationRef.current = false;
        }
    }

    function requestRestore(type, item) {
        if (locked || showConfirm) return;

        setMessage('');
        setError('');
        setWarning('');

        setRestoreTarget({
            type,
            item
        });
    }

    return (
        <section className="sm-section">

            <div className="sm-section-heading">
                <h3>Administración de datos antiguos</h3>
                <p>Organiza tu información sin perderla.</p>
            </div>

            <div className="sm-cleanup-card">

                <div className="sm-cleanup-header">

                    <div className="sm-cleanup-icon sm-archive-icon">
                        <Archive size={23} />
                    </div>

                    <div>
                        <strong>Archivo personal</strong>
                        <p>Conserva tu historial organizado.</p>
                    </div>

                </div>

                {/* PERIODO */}

                <div className="sm-cleanup-field">

                    <span>Antigüedad de los registros</span>

                    <div
                        className="sm-period-options"
                        style={{
                            gridTemplateColumns: 'repeat(3, 1fr)'
                        }}
                    >
                        {[
                            { value: 3, label: '3 meses' },
                            { value: 6, label: '6 meses' },
                            { value: 12, label: '1 año' }
                        ].map(option => (
                            <button
                                key={option.value}
                                type="button"
                                className={`sm-period-button ${months === option.value
                                        ? 'active'
                                        : ''
                                    }`}
                                aria-pressed={
                                    months === option.value
                                }
                                disabled={
                                    locked ||
                                    showConfirm ||
                                    Boolean(restoreTarget)
                                }
                                onClick={() => {
                                    setMonths(option.value);
                                    setMessage('');
                                    setWarning('');
                                }}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>

                    <small>
                        Registros de hace más de {months} meses.
                    </small>

                </div>

                {/* VISTA PREVIA */}

                <div className="sm-cleanup-stats">

                    <div>
                        <span>Actividades personales</span>
                        <strong>
                            {loading
                                ? '...'
                                : preview?.eventCount ?? '—'}
                        </strong>
                    </div>

                    <div>
                        <span>Ciclos finalizados</span>
                        <strong>
                            {loading
                                ? '...'
                                : preview?.cycleCount ?? '—'}
                        </strong>
                    </div>

                    <div>
                        <span>Actividades académicas vinculadas</span>
                        <strong>
                            {loading
                                ? '...'
                                : preview?.linkedEventCount ?? '—'}
                        </strong>
                    </div>

                    <div>
                        <span>Total archivable</span>
                        <strong>
                            {loading
                                ? '...'
                                : preview?.totalCount ?? '—'}
                        </strong>
                    </div>

                    <div>
                        <span>Tamaño estimado de la selección</span>
                        <strong>
                            {loading
                                ? '...'
                                : preview
                                    ? formatBytes(preview.totalBytes)
                                    : '—'}
                        </strong>
                    </div>

                    <div>
                        <span>Actividades y ciclos en el archivo</span>
                        <strong>
                            {loading ? '...' : archivedCount}
                        </strong>
                    </div>

                </div>

                {!loading && preview?.totalCount === 0 && (
                    <p className="sm-cleanup-success">
                        No se encontraron registros que
                        cumplan los criterios de archivado.
                    </p>
                )}

                {/* PROTECCIÓN */}

                <div className="sm-cleanup-safe">

                    <ShieldCheck size={20} />

                    <p>
                        Tus actividades pendientes, recuerdos,
                        notas y cartas están protegidos.
                        La información archivada se conserva
                        en tus estadísticas y puede restaurarse.
                        Archivar no libera espacio significativo.
                    </p>

                </div>

                {/* ARCHIVAR */}

                {!showConfirm ? (
                    <button
                        type="button"
                        className="sm-archive-button"
                        disabled={
                            locked ||
                            Boolean(restoreTarget) ||
                            !preview?.totalCount
                        }
                        onClick={() => {
                            setMessage('');
                            setWarning('');
                            setShowConfirm(true);
                        }}
                    >
                        <Archive size={18} />
                        Archivar información
                    </button>
                ) : (
                    <div className="sm-archive-confirm">

                        <strong>
                            ¿Archivar esta información?
                        </strong>

                        <p>
                            Se archivarán{' '}
                            {preview?.eventCount ?? 0}
                            {' '}actividades personales,{' '}
                            {preview?.cycleCount ?? 0}
                            {' '}ciclos académicos y{' '}
                            {preview?.linkedEventCount ?? 0}
                            {' '}actividades académicas vinculadas.
                        </p>

                        <p>
                            Dejarán de aparecer en tus módulos
                            habituales. No se eliminarán tus
                            cursos, horarios ni tareas.
                            Podrás restaurarlos cuando quieras.
                        </p>

                        <div className="sm-cleanup-actions">

                            <button
                                type="button"
                                className="sm-cleanup-cancel"
                                disabled={busy}
                                onClick={() =>
                                    setShowConfirm(false)
                                }
                            >
                                Cancelar
                            </button>

                            <button
                                type="button"
                                className="sm-archive-button"
                                disabled={
                                    locked ||
                                    !preview?.totalCount
                                }
                                onClick={handleArchive}
                            >
                                {busy
                                    ? 'Archivando...'
                                    : 'Confirmar'}
                            </button>

                        </div>

                    </div>
                )}

                {/* ACTUALIZAR */}

                <button
                    type="button"
                    className="sm-cleanup-cancel"
                    disabled={
                        locked ||
                        showConfirm ||
                        Boolean(restoreTarget)
                    }
                    onClick={() => {
                        setMessage('');
                        setWarning('');
                        setRevision(value => value + 1);
                    }}
                >
                    <RefreshCw size={15} />
                    {' '}Actualizar análisis
                </button>

                {/* LISTADO */}

                <button
                    type="button"
                    className="sm-archive-button"
                    disabled={
                        locked ||
                        showConfirm ||
                        Boolean(restoreTarget)
                    }
                    aria-expanded={showArchived}
                    onClick={() =>
                        setShowArchived(value => !value)
                    }
                >
                    <ArchiveRestore size={18} />

                    {showArchived
                        ? 'Ocultar archivo personal'
                        : `Ver archivo personal (${archivedCount})`}
                </button>

                {showArchived && (
                    <div className="sm-archive-list">

                        {archivedCount === 0 && (
                            <div className="sm-archive-empty">

                                <Archive size={32} />

                                <p>
                                    Todavía no tienes información
                                    archivada.
                                </p>

                            </div>
                        )}

                        {archived.events.length > 0 && (
                            <strong>
                                Actividades personales
                            </strong>
                        )}

                        {archived.events.map(event => (
                            <article
                                key={`event-${event.id}`}
                                className="sm-archive-item"
                            >

                                <div className="sm-archive-item-icon">
                                    <CalendarDays size={21} />
                                </div>

                                <div className="sm-archive-item-info">

                                    <strong>{event.title}</strong>

                                    <small>
                                        {formatDate(event.date)}
                                        {' · '}Completada
                                    </small>

                                    <small>
                                        Archivada el{' '}
                                        {formatDate(event.archivedAt)}
                                    </small>

                                </div>

                                <button
                                    type="button"
                                    className="sm-archive-restore"
                                    title="Restaurar actividad"
                                    aria-label={`Restaurar ${event.title}`}
                                    disabled={
                                        locked ||
                                        showConfirm ||
                                        Boolean(restoreTarget)
                                    }
                                    onClick={() =>
                                        requestRestore('event', event)
                                    }
                                >
                                    <ArchiveRestore size={18} />
                                </button>

                            </article>
                        ))}

                        {archived.cycles.length > 0 && (
                            <strong>Ciclos académicos</strong>
                        )}

                        {archived.cycles.map(cycle => (
                            <article
                                key={`cycle-${cycle.id}`}
                                className="sm-archive-item"
                            >

                                <div className="sm-archive-item-icon">
                                    <GraduationCap size={21} />
                                </div>

                                <div className="sm-archive-item-info">

                                    <strong>{cycle.name}</strong>

                                    <small>
                                        {formatDate(cycle.startDate)}
                                        {' – '}
                                        {formatDate(cycle.endDate)}
                                    </small>

                                    <small>
                                        {cycle.linkedEventCount}
                                        {' '}actividades vinculadas
                                    </small>

                                    <small>
                                        Archivado el{' '}
                                        {formatDate(cycle.archivedAt)}
                                    </small>

                                </div>

                                <button
                                    type="button"
                                    className="sm-archive-restore"
                                    title="Restaurar ciclo"
                                    aria-label={`Restaurar ${cycle.name}`}
                                    disabled={
                                        locked ||
                                        showConfirm ||
                                        Boolean(restoreTarget)
                                    }
                                    onClick={() =>
                                        requestRestore('cycle', cycle)
                                    }
                                >
                                    <ArchiveRestore size={18} />
                                </button>

                            </article>
                        ))}

                    </div>
                )}

                {/* CONFIRMAR RESTAURACIÓN */}

                {restoreTarget && (
                    <div className="sm-archive-confirm">

                        <strong>
                            ¿Restaurar información?
                        </strong>

                        <p>
                            «{restoreTarget.type === 'event'
                                ? restoreTarget.item.title
                                : restoreTarget.item.name}»
                            volverá a estar disponible en su
                            módulo correspondiente.
                        </p>

                        {restoreTarget.type === 'cycle' && (
                            <p>
                                Se restaurarán también sus
                                actividades académicas vinculadas.
                                El ciclo permanecerá inactivo.
                            </p>
                        )}

                        <div className="sm-cleanup-actions">

                            <button
                                type="button"
                                className="sm-cleanup-cancel"
                                disabled={busy}
                                onClick={() =>
                                    setRestoreTarget(null)
                                }
                            >
                                Cancelar
                            </button>

                            <button
                                type="button"
                                className="sm-archive-button"
                                disabled={locked}
                                onClick={handleRestore}
                            >
                                {busy
                                    ? 'Restaurando...'
                                    : 'Restaurar'}
                            </button>

                        </div>

                    </div>
                )}

                {/* MENSAJES */}

                {message && (
                    <p
                        className="sm-cleanup-success"
                        role="status"
                    >
                        {message}
                    </p>
                )}

                {warning && (
                    <p
                        className="sm-cleanup-error"
                        role="alert"
                    >
                        {warning}
                    </p>
                )}

                {error && (
                    <p
                        className="sm-cleanup-error"
                        role="alert"
                    >
                        {error}
                    </p>
                )}

            </div>

        </section>
    );
}
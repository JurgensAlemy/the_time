import { useEffect, useState, useRef } from 'react';
import {
    Camera,
    Heart,
    CalendarDays,
    RefreshCw
} from 'lucide-react';

import SharedMomentPhotoReplace from './SharedMomentPhotoReplace';

import SharedMomentFeedback, {
    useMomentFeedback
} from './SharedMomentFeedback';

import {
    getOfflineMomentOperations,
    resolveOfflineMomentConflict
} from '../services/sharedMomentOperationsService';

import ConfirmDialog from './ConfirmDialog';

import {
    getSharedMoments,
    retryPendingSharedMomentPhotoCleanup,
    syncSharedMomentOperations
} from '../services/sharedSpaceService';

import SharedMomentDelete from './SharedMomentDelete';
import SharedMomentPhoto from './SharedMomentPhoto';

import SharedMomentFilters, {
    DEFAULT_MOMENT_FILTERS,
    filterSharedMoments
} from './SharedMomentFilters';

import SharedMomentForm from './SharedMomentForm';
import { Plus, Pencil } from 'lucide-react';

import SharedEditorCard from './SharedEditorCard';

import '../styles/shared-moments.css';

function formatMomentDate(value) {
    if (!value) return 'Sin fecha';

    const date = new Date(`${value.slice(0, 10)}T00:00:00`);

    if (Number.isNaN(date.getTime())) return 'Sin fecha';

    return date.toLocaleDateString('es-PE', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
}

export default function SharedMoments({
    accountId,
    coupleId,
    partnerName
}) {
    const [result, setResult] = useState(null);
    const [revision, setRevision] = useState(0);
    const [filters, setFilters] = useState({
        ...DEFAULT_MOMENT_FILTERS
    });
    const [showForm, setShowForm] = useState(false);
    const [editingMomentId, setEditingMomentId] =
        useState(null);

    const [cleanupWarning, setCleanupWarning] =
        useState('');

    const { notice, notify, dismiss } =
        useMomentFeedback();

    const [pendingOperations, setPendingOperations] =
        useState([]);

    const [conflictChoice, setConflictChoice] =
        useState(null);

    const conflictLock = useRef(false);

    useEffect(() => {
        let active = true;

        async function loadMoments() {
            try {
                const context = {
                    accountId,
                    coupleId
                };

                const before =
                    await getOfflineMomentOperations(context);

                if (!active) return;

                setPendingOperations(before);

                const syncResult =
                    await syncSharedMomentOperations(context);

                const data = await getSharedMoments();

                const remaining =
                    await getOfflineMomentOperations(context);

                if (!active) return;

                setPendingOperations(remaining);

                if (syncResult.synced > 0) {
                    notify(
                        'Recuerdos sincronizados',
                        'Los cambios locales ya fueron compartidos.'
                    );
                }

                if (!active) return;

                setResult({
                    moments: data.filter(
                        moment => moment.couple_id === coupleId
                    ),
                    error: ''
                });

                try {
                    const cleanup =
                        await retryPendingSharedMomentPhotoCleanup({
                            expectedAccountId: accountId,
                            expectedCoupleId: coupleId
                        });

                    if (!active) return;

                    setCleanupWarning(
                        cleanup.pending > 0
                            ? 'Hay fotografías pendientes de limpieza. Se reintentará al actualizar.'
                            : ''
                    );

                } catch {
                    if (!active) return;

                    setCleanupWarning(
                        'No se pudo comprobar la limpieza de fotografías.'
                    );
                }

            } catch (error) {
                if (!active) return;

                setResult({
                    moments: [],
                    error: error.message ||
                        'No se pudieron consultar los recuerdos.'
                });
            }
        }

        void loadMoments();

        return () => {
            active = false;
        };
    }, [accountId, coupleId, revision]);

    function refreshMoments() {
        setRevision(value => value + 1);
    }

    async function resolveConflict() {
        if (!conflictChoice || conflictLock.current) {
            return;
        }

        conflictLock.current = true;

        try {
            await resolveOfflineMomentConflict({
                accountId,
                coupleId,
                momentId: conflictChoice.operation.entityId,
                decision: conflictChoice.decision
            });

            if (conflictChoice.decision === 'copy') {
                notify(
                    'Copia guardada',
                    'Se compartirá como un nuevo recuerdo.',
                    'pending'
                );
            } else {
                notify(
                    'Conflicto resuelto',
                    'Se conservó la versión compartida.'
                );
            }

            setConflictChoice(null);
            refreshMoments();

        } catch (error) {
            notify(
                'No se pudo resolver el conflicto',
                error.message,
                'error'
            );
        } finally {
            conflictLock.current = false;
        }
    }

    const moments = result?.moments ?? [];
    const pendingIds = new Set(
        pendingOperations.map(op => op.entityId)
    );
    const loading = result === null;

    const visibleMoments = filterSharedMoments(
        moments,
        filters,
        accountId
    );

    useEffect(() => {
        if (loading || showForm || editingMomentId) return;

        let active = true;
        let requesting = false;

        async function refreshSilently() {
            if (
                !active ||
                requesting ||
                document.visibilityState !== 'visible'
            ) return;

            requesting = true;

            try {
                const data = await getSharedMoments();

                const remaining = await getOfflineMomentOperations({
                    accountId,
                    coupleId
                });

                if (!active) return;

                setPendingOperations(remaining);

                setResult({
                    moments: data.filter(
                        moment => moment.couple_id === coupleId
                    ),
                    error: ''
                });

            } catch (error) {
                console.warn(
                    'No se pudieron actualizar los recuerdos.',
                    error.message
                );

            } finally {
                requesting = false;
            }
        }

        const interval = window.setInterval(
            refreshSilently,
            30000
        );

        document.addEventListener(
            'visibilitychange',
            refreshSilently
        );

        return () => {
            active = false;

            window.clearInterval(interval);

            document.removeEventListener(
                'visibilitychange',
                refreshSilently
            );
        };

    }, [
        accountId,
        coupleId,
        loading,
        showForm,
        editingMomentId,
        revision
    ]);

    return (
        <section
            className="shared-moments"
            aria-busy={loading}
        >
            <div className="shared-moments-header">

                <div className="shared-moments-icon">
                    <Camera size={24} />
                </div>

                <div className="shared-moments-heading">
                    <h3>Recuerdos compartidos</h3>
                    <p>Momentos de nuestra historia</p>
                </div>

                <button
                    type="button"
                    className="shared-moments-refresh"
                    onClick={refreshMoments}
                    disabled={
                        loading ||
                        showForm ||
                        Boolean(editingMomentId)
                    }
                    aria-label="Actualizar recuerdos"
                >
                    <RefreshCw
                        size={19}
                        className={
                            loading
                                ? 'shared-moments-spinner'
                                : ''
                        }
                    />
                </button>

            </div>

            <SharedMomentFeedback
                notice={notice}
                onClose={dismiss}
            />

            {conflictChoice && (
                <ConfirmDialog
                    open={true}
                    title="Resolver conflicto"
                    message={
                        conflictChoice.decision === 'copy'
                            ? 'Se conservará el recuerdo original y tus cambios de texto se guardarán en otro recuerdo.'
                            : 'Tus cambios locales serán descartados y se conservará la versión compartida.'
                    }
                    confirmText={
                        conflictChoice.decision === 'copy'
                            ? 'Guardar copia'
                            : 'Conservar versión compartida'
                    }
                    danger={conflictChoice.decision !== 'copy'}
                    onConfirm={resolveConflict}
                    onCancel={() => {
                        if (!conflictLock.current) {
                            setConflictChoice(null);
                        }
                    }}
                >
                    {conflictChoice.operation.payload && (
                        <div className="moment-pending-entry">

                            <small>Tu cambio local</small>

                            <strong>
                                {conflictChoice.operation.payload.title}
                            </strong>

                            <p>
                                {conflictChoice.operation.payload.description}
                            </p>

                        </div>
                    )}
                </ConfirmDialog>
            )}

            {pendingOperations.length > 0 && (
                <div className="moment-pending-panel">

                    <strong>Cambios sin sincronizar</strong>

                    {pendingOperations.map(op => (
                        <div
                            key={op.id}
                            className="moment-pending-entry"
                        >
                            <span>
                                {op.payload?.title ||
                                    moments.find(
                                        moment => moment.id === op.entityId
                                    )?.title ||
                                    'Recuerdo pendiente'}
                            </span>

                            <small>
                                {op.status === 'conflict'
                                    ? 'Requiere revisión'
                                    : 'Pendiente de sincronización'}
                            </small>

                            {op.status === 'conflict' && (
                                <div className="moment-conflict-actions">

                                    <button
                                        type="button"
                                        className="moment-filter-toggle"
                                        onClick={() => setConflictChoice({
                                            operation: op,
                                            decision: 'server'
                                        })}
                                    >
                                        Conservar versión compartida
                                    </button>

                                    {op.payload && (
                                        <button
                                            type="button"
                                            className="moment-filter-toggle"
                                            onClick={() => setConflictChoice({
                                                operation: op,
                                                decision: 'copy'
                                            })}
                                        >
                                            Guardar mis cambios como copia
                                        </button>
                                    )}

                                </div>
                            )}
                        </div>
                    ))}

                    <button
                        type="button"
                        className="moment-filter-toggle"
                        onClick={refreshMoments}
                        disabled={showForm || Boolean(editingMomentId)}
                    >
                        <RefreshCw size={15} />
                        Reintentar sincronización
                    </button>

                </div>
            )}

            {cleanupWarning && (
                <div
                    className="shared-moments-cleanup"
                    role="status"
                >
                    {cleanupWarning}
                </div>
            )}

            <button
                type="button"
                className="shared-moment-new"
                disabled={
                    loading ||
                    Boolean(result?.error) ||
                    showForm ||
                    Boolean(editingMomentId)
                }
                onClick={() => setShowForm(true)}
            >
                <Plus size={19} />
                Nuevo recuerdo
            </button>

            {showForm && (
                <SharedEditorCard title="Nuevo recuerdo">

                    <SharedMomentForm
                        accountId={accountId}
                        coupleId={coupleId}
                        onCancel={() => setShowForm(false)}
                        onSaved={() => {
                            setShowForm(false);

                            notify(
                                'Recuerdo compartido',
                                'Se guardó correctamente en Nuestro espacio.'
                            );

                            refreshMoments();
                        }}
                    />

                </SharedEditorCard>
            )}

            {!loading && !result?.error && moments.length > 0 && (
                <SharedMomentFilters
                    filters={filters}
                    onChange={setFilters}
                    count={visibleMoments.length}
                    disabled={showForm || Boolean(editingMomentId)}
                />
            )}

            {loading ? (

                <div className="shared-moments-empty">
                    <p>Cargando nuestros recuerdos...</p>
                </div>

            ) : result.error ? (

                <div
                    className="shared-moments-error"
                    role="alert"
                >
                    {result.error}
                </div>

            ) : moments.length === 0 ? (

                <div className="shared-moments-empty">
                    <Heart size={36} />

                    <h4>Nuestra historia comienza aquí</h4>

                    <p>
                        Todavía no tienen recuerdos compartidos.
                    </p>
                </div>

            ) : (

                <div className="shared-moments-list">

                    {visibleMoments.length === 0 && (
                        <div className="shared-moments-empty">
                            <h4>No encontramos recuerdos</h4>
                            <p>Prueba con otra búsqueda o cambia las fechas.</p>
                        </div>
                    )}

                    {visibleMoments.map(moment => (

                        <article
                            className="shared-moment-card"
                            key={moment.id}
                            data-shared-entity-id={moment.id}
                        >
                            <div className="shared-moment-date">
                                <CalendarDays size={14} />
                                {formatMomentDate(moment.date)}
                            </div>

                            <h4>
                                {moment.title || 'Sin título'}
                            </h4>

                            {moment.description && (
                                <p>{moment.description}</p>
                            )}

                            <SharedMomentPhoto
                                key={`photo-${moment.id}-${moment.photo_path || 'empty'}`}
                                moment={moment}
                                accountId={accountId}
                                coupleId={coupleId}
                                onUploaded={refreshMoments}
                            />

                            <SharedMomentPhotoReplace
                                moment={moment}
                                accountId={accountId}
                                coupleId={coupleId}
                                disabled={
                                    showForm ||
                                    Boolean(editingMomentId) ||
                                    pendingIds.has(moment.id)
                                }
                                onUploaded={() => {
                                    notify(
                                        'Fotografía actualizada',
                                        'La nueva fotografía ya fue compartida.'
                                    );

                                    refreshMoments();
                                }}
                            />

                            <div className="shared-moment-author">
                                <Heart size={13} />

                                {moment.author_id === accountId
                                    ? 'Compartido por ti'
                                    : `Compartido por ${partnerName}`}
                            </div>

                            {moment.author_id === accountId &&
                                !pendingIds.has(moment.id) && (

                                    <>
                                        <div className="shared-moment-action-bar">

                                            <button
                                                type="button"
                                                className="shared-moment-edit"
                                                disabled={
                                                    showForm ||
                                                    Boolean(editingMomentId)
                                                }
                                                onClick={() =>
                                                    setEditingMomentId(moment.id)
                                                }
                                            >
                                                <Pencil size={15} />
                                                Editar
                                            </button>

                                            <SharedMomentDelete
                                                moment={moment}
                                                accountId={accountId}
                                                coupleId={coupleId}
                                                disabled={
                                                    showForm ||
                                                    Boolean(editingMomentId)
                                                }
                                                onDeleted={() => {
                                                    notify(
                                                        'Recuerdo eliminado',
                                                        'Ya no aparece en los recuerdos compartidos.'
                                                    );

                                                    refreshMoments();
                                                }}
                                            />

                                        </div>

                                        {editingMomentId === moment.id && (

                                            <SharedEditorCard title="Editar recuerdo">

                                                <SharedMomentForm
                                                    key={`edit-${moment.id}`}
                                                    accountId={accountId}
                                                    coupleId={coupleId}
                                                    moment={moment}
                                                    onCancel={() =>
                                                        setEditingMomentId(null)
                                                    }
                                                    onSaved={() => {
                                                        setEditingMomentId(null);

                                                        notify(
                                                            'Recuerdo actualizado',
                                                            'Los cambios se guardaron correctamente.'
                                                        );

                                                        refreshMoments();
                                                    }}
                                                />

                                            </SharedEditorCard>

                                        )}

                                    </>
                                )}

                        </article>

                    ))}

                </div>

            )}

        </section>
    );
}
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';

import {
    Gift, CalendarHeart, CalendarDays,
    CheckCircle2, Heart, Plus, Pencil,
    Trash2, RotateCcw, RefreshCw,
    Bell, Repeat, X, WifiOff
} from 'lucide-react';

import WishForm, { wishCategories } from './WishForm';

import SpecialDateForm, {
    specialDateCategories
} from './SpecialDateForm';

import SharedMomentFilters, {
    DEFAULT_PLAN_FILTERS,
    filterSharedMoments
} from './SharedMomentFilters';

import SharedMomentFeedback, {
    useMomentFeedback
} from './SharedMomentFeedback';

import ConfirmDialog from './ConfirmDialog';
import SharedEditorCard from './SharedEditorCard';

import {
    getSharedPlans
} from '../services/sharedPlanService';

import {
    queueSharedPlanChange,
    getLocalSharedPlanState,
    undoSharedPlanChange,
    resolveSharedPlanConflict,
    syncSharedPlanOperations
} from '../services/sharedPlanOperationsService';

import {
    calculateNextDate
} from '../services/specialDateUtils';

import {
    playCelebrationSound
} from '../services/soundService';

import '../styles/shared-moments.css';
import '../styles/shared-plans.css';

function formatDate(value) {
    if (!value) return 'Sin fecha objetivo';

    return new Date(`${value.slice(0, 10)}T00:00:00`)
        .toLocaleDateString('es-PE', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
}

function formValues(row) {
    if (!row) return null;

    return {
        title: row.title,
        description: row.description,
        category: row.category,
        date: row.date,
        targetDate: row.date ?? '',
        annual: row.annual,
        reminderEnabled: row.reminder_enabled,
        reminderTime: row.reminder_time,
        reminderDays: row.reminder_days
    };
}

function dateCountdown(row) {
    const result = calculateNextDate(
        row.date,
        row.annual
    );

    if (result.isToday) return '¡Es hoy!';

    if (result.isPast) return 'Fecha pasada';

    return result.daysRemaining === 1
        ? 'Falta 1 día'
        : `Faltan ${result.daysRemaining} días`;
}

export default function SharedPlans({
    accountId,
    coupleId,
    partnerName,
    kind,
    offline = false,
    readOnly = false
}) {
    const isWish = kind === 'wish';

    const singular = isWish ? 'deseo' : 'fecha especial';
    const plural = isWish ? 'deseos' : 'fechas especiales';

    const categories = isWish
        ? wishCategories
        : specialDateCategories;

    const HeadingIcon = isWish ? Gift : CalendarHeart;

    const Form = isWish ? WishForm : SpecialDateForm;

    const context = { accountId, coupleId, kind };

    const [view, setView] = useState({
        items: [],
        operations: [],
        editable: false,
        loading: true,
        error: '',
        cachedAt: null
    });

    const [filters, setFilters] = useState({
        ...DEFAULT_PLAN_FILTERS
    });

    const [revision, setRevision] = useState(0);
    const [form, setForm] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [conflictChoice, setConflictChoice] =
        useState(null);
    const [busy, setBusy] = useState(false);
    const [celebration, setCelebration] = useState(null);

    const lock = useRef(false);
    const mounted = useRef(false);

    const { notice, notify, dismiss } =
        useMomentFeedback();

    useEffect(() => {
        mounted.current = true;

        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        let active = true;

        setView(previous => ({
            ...previous,
            loading: true,
            error: ''
        }));

        async function load() {
            try {
                const scope = {
                    accountId,
                    coupleId,
                    kind
                };

                let remotePlans = null;
                let networkError = '';
                let synced = 0;

                if (!offline && !readOnly) {
                    try {
                        const result =
                            await syncSharedPlanOperations(scope);

                        synced = result.synced;
                    } catch (error) {
                        console.warn(
                            'La sincronización continúa pendiente.',
                            error
                        );
                    }

                    try {
                        remotePlans = await getSharedPlans(scope);
                    } catch (error) {
                        networkError = error.message;
                    }
                }

                const result = await getLocalSharedPlanState(
                    scope,
                    remotePlans
                );

                if (!active) return;

                setView({
                    ...result,
                    loading: false,
                    error: networkError
                });

                if (synced > 0 && kind === 'special_date') {
                    notify(
                        'Cambios sincronizados',
                        'Tus cambios ya están compartidos.'
                    );
                }

                if (kind === 'special_date') {
                    window.dispatchEvent(
                        new Event('thetime:shared-reminders-changed')
                    );
                }

            } catch (error) {
                if (!active) return;

                setView(previous => ({
                    ...previous,
                    loading: false,
                    error: error.message ||
                        'No se pudieron cargar los registros.'
                }));
            }
        }

        void load();

        return () => {
            active = false;
        };

    }, [accountId, coupleId, kind, offline, readOnly, revision]);

    useEffect(() => {
        if (
            offline || form || deleting || conflictChoice ||
            busy || celebration || view.loading
        ) return;

        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') {
                setRevision(value => value + 1);
            }
        }, 30000);

        return () => clearInterval(timer);

    }, [
        offline,
        form,
        deleting,
        conflictChoice,
        busy,
        celebration,
        view.loading
    ]);

    useEffect(() => {
        if (!celebration) return;

        const timer = setTimeout(
            () => setCelebration(null),
            4500
        );

        return () => clearTimeout(timer);
    }, [celebration]);

    function refresh() {
        setRevision(value => value + 1);
    }

    async function mutate(request, options = {}) {
        if (
            readOnly ||
            !view.editable ||
            lock.current ||
            view.loading
        ) {
            throw new Error(
                'El registro no está disponible para edición.'
            );
        }

        lock.current = true;
        setBusy(true);

        let saved = false;

        try {
            const result = await request();

            saved = true;

            if (kind === 'special_date') {
                window.dispatchEvent(
                    new Event('thetime:shared-reminders-changed')
                );
            }

            if (!mounted.current) return;

            if (options.closeForm) {
                setForm(null);
            }

            const local = await getLocalSharedPlanState(context);

            if (!mounted.current) return;

            setView({
                ...local,
                loading: false,
                error: ''
            });

            const pending = local.operations.find(
                op => op.entityId === result.entityId
            );

            if (pending) {
                notify(
                    'Cambio guardado',
                    'Se sincronizará automáticamente.',
                    'pending'
                );
            } else {
                notify(
                    options.title || 'Cambio guardado',
                    'El almacenamiento local se actualizó.'
                );
            }

            if (options.celebrate) {
                setCelebration({
                    title: options.wishTitle
                });

                void playCelebrationSound();
            }

            refresh();

        } catch (error) {
            if (mounted.current) {
                if (saved) {
                    notify(
                        'Cambio guardado localmente',
                        'Actualiza para comprobar el resultado.',
                        'pending'
                    );

                    refresh();
                } else {
                    notify(
                        'No se pudo guardar',
                        error.message,
                        'error'
                    );
                }
            }

            if (!saved) throw error;

        } finally {
            lock.current = false;

            if (mounted.current) {
                setBusy(false);
            }
        }
    }

    async function save(values) {
        const row = form?.row;

        await mutate(
            () => queueSharedPlanChange({
                ...context,
                row,
                operation: row ? 'update' : 'create',
                values
            }),
            {
                closeForm: true
            }
        );
    }

    function toggleWish(row) {
        const completed = row.status !== 'completed';

        void mutate(
            () => queueSharedPlanChange({
                ...context,
                row,
                operation: 'update',
                completed
            }),
            {
                celebrate: completed,
                wishTitle: row.title,
                title: 'Deseo actualizado'
            }
        ).catch(() => { });
    }

    function confirmDelete() {
        if (!deleting || lock.current) return;

        const row = deleting;

        setDeleting(null);

        void mutate(
            () => queueSharedPlanChange({
                ...context,
                row,
                operation: 'delete'
            }),
            { title: 'Registro eliminado' }
        ).catch(() => { });
    }

    function undoChange(op) {
        void mutate(
            () => undoSharedPlanChange({
                ...context,
                planId: op.entityId
            }),
            { title: 'Cambio deshecho' }
        ).catch(() => { });
    }

    function resolveConflict() {
        if (!conflictChoice || lock.current) return;

        const { operation, decision } = conflictChoice;

        setConflictChoice(null);

        void mutate(
            () => resolveSharedPlanConflict({
                ...context,
                planId: operation.entityId,
                decision
            }),
            { title: 'Conflicto resuelto' }
        ).catch(() => { });
    }

    const visible = filterSharedMoments(
        view.items,
        filters,
        accountId
    );

    const completedCount = view.items.filter(
        row => row.status === 'completed'
    ).length;

    const progress = view.items.length
        ? Math.round(completedCount / view.items.length * 100)
        : 0;

    const canWrite = !readOnly && view.editable;

    const controlsDisabled =
        busy ||
        view.loading ||
        Boolean(view.error) ||
        !canWrite;

    const actionsDisabled =
        controlsDisabled || Boolean(form);

    return (
        <section
            className="shared-moments shared-plans"
            style={{
                '--plan-color': isWish
                    ? '#a78bfa'
                    : '#fbbf24'
            }}
            aria-busy={view.loading || busy}
        >
            <SharedMomentFeedback
                notice={notice}
                onClose={dismiss}
            />

            <div className="shared-moments-header">

                <div className="shared-moments-icon">
                    <HeadingIcon size={24} />
                </div>

                <div className="shared-moments-heading">
                    <h3>
                        {isWish
                            ? 'Nuestros deseos'
                            : 'Fechas especiales'}
                    </h3>

                    <p>
                        {isWish
                            ? 'Sueños que queremos cumplir juntos'
                            : 'Días importantes para los dos'}
                    </p>
                </div>

                {!offline && (
                    <button
                        type="button"
                        className="shared-moments-refresh"
                        aria-label="Actualizar"
                        disabled={
                            busy || view.loading || Boolean(form)
                        }
                        onClick={refresh}
                    >
                        <RefreshCw
                            size={19}
                            className={
                                view.loading
                                    ? 'shared-moments-spinner'
                                    : ''
                            }
                        />
                    </button>
                )}

            </div>

            {offline && (
                <div className="shared-plan-notice">
                    <WifiOff size={17} />

                    {readOnly || !view.editable
                        ? 'Copia local · Solo lectura'
                        : 'Sin conexión · Tus cambios se guardan en este dispositivo.'}
                </div>
            )}

            {view.operations.length > 0 && !readOnly && (
                <div className="moment-pending-panel">

                    <strong>
                        {view.operations.length === 1
                            ? '1 cambio sin sincronizar'
                            : `${view.operations.length} cambios sin sincronizar`}
                    </strong>

                    {view.operations.map(op => (
                        <div key={op.id} className="moment-pending-entry">

                            <strong>
                                {op.title || 'Registro pendiente'}
                            </strong>

                            <small>
                                {op.status === 'conflict'
                                    ? 'Requiere revisión'
                                    : op.attemptedAt
                                        ? 'Pendiente de confirmación'
                                        : op.operation === 'create'
                                            ? 'Creación pendiente'
                                            : op.operation === 'delete'
                                                ? 'Eliminación pendiente'
                                                : 'Edición pendiente'}
                            </small>

                            {op.status === 'conflict' ? (
                                <div className="moment-conflict-actions">

                                    <button
                                        type="button"
                                        className="moment-filter-toggle"
                                        disabled={actionsDisabled}
                                        onClick={() =>
                                            setConflictChoice({
                                                operation: op,
                                                decision: 'server'
                                            })
                                        }
                                    >
                                        Conservar versión compartida
                                    </button>

                                    {op.payload && (
                                        <button
                                            type="button"
                                            className="moment-filter-toggle"
                                            disabled={actionsDisabled}
                                            onClick={() =>
                                                setConflictChoice({
                                                    operation: op,
                                                    decision: 'copy'
                                                })
                                            }
                                        >
                                            Guardar mis cambios como copia
                                        </button>
                                    )}

                                </div>
                            ) : !op.attemptedAt && (
                                <button
                                    type="button"
                                    className="moment-filter-toggle"
                                    disabled={actionsDisabled}
                                    onClick={() => undoChange(op)}
                                >
                                    <RotateCcw size={15} />
                                    Deshacer cambio
                                </button>
                            )}

                        </div>
                    ))}

                    {!offline && (
                        <button
                            type="button"
                            className="moment-filter-toggle"
                            disabled={actionsDisabled}
                            onClick={refresh}
                        >
                            <RefreshCw size={15} />
                            Reintentar sincronización
                        </button>
                    )}

                </div>
            )}

            {isWish && (
                <div className="shared-plan-progress">
                    <div>
                        <strong>{completedCount} de {view.items.length}</strong>
                        <span>Deseos cumplidos</span>
                    </div>

                    <strong>{progress}%</strong>

                    <div
                        className="shared-plan-progress-track"
                        role="progressbar"
                        aria-label="Deseos cumplidos"
                        aria-valuenow={progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                    >
                        <motion.div
                            animate={{ width: `${progress}%` }}
                            transition={{ duration: 0.4 }}
                        />
                    </div>
                </div>
            )}

            {canWrite && (
                <button
                    type="button"
                    className="shared-moment-new"
                    disabled={actionsDisabled}
                    onClick={() => setForm({ row: null })}
                >
                    <Plus size={19} />

                    {isWish
                        ? 'Nuevo deseo'
                        : 'Nueva fecha especial'}
                </button>
            )}

            {form && (
                <SharedEditorCard
                    title={
                        form.row
                            ? `Editar ${singular}`
                            : isWish
                                ? 'Nuevo deseo'
                                : 'Nueva fecha especial'
                    }
                    accent={
                        isWish
                            ? '#a78bfa'
                            : '#fbbf24'
                    }
                    offline={offline}
                >
                    <Form
                        key={form.row?.id || 'new-plan'}
                        initialData={
                            form.row
                                ? formValues(form.row)
                                : undefined
                        }
                        onSave={save}
                        onCancel={() => setForm(null)}
                    />
                </SharedEditorCard>
            )}

            {view.items.length > 0 && (
                <SharedMomentFilters
                    filters={filters}
                    onChange={setFilters}
                    count={visible.length}
                    disabled={Boolean(form) || busy}
                    singular={singular}
                    plural={plural}
                    defaultFilters={DEFAULT_PLAN_FILTERS}
                    categoryOptions={categories}
                    statusOptions={isWish ? [
                        { id: 'pending', label: 'Pendientes' },
                        { id: 'completed', label: 'Cumplidos' }
                    ] : []}
                />
            )}

            {view.error && (
                <p className="shared-moments-error" role="alert">
                    {view.error}
                </p>
            )}

            {view.loading && !view.items.length && (
                <p className="shared-moments-empty">
                    Cargando {plural}...
                </p>
            )}

            {!view.loading && !view.error &&
                visible.length === 0 && (
                    <div className="shared-moments-empty">
                        <HeadingIcon size={35} />

                        <h4>
                            {view.items.length
                                ? 'Sin resultados'
                                : offline && !view.cachedAt
                                    ? 'Todavía no hay una copia local'
                                    : isWish
                                        ? 'Todo comienza con un deseo'
                                        : 'Hay días que merecen recordarse'}
                        </h4>

                        <p>
                            {view.items.length
                                ? 'Prueba con otros filtros.'
                                : offline && !view.cachedAt
                                    ? 'Abre este apartado con internet para descargarlo.'
                                    : `Todavía no tienen ${plural}.`}
                        </p>
                    </div>
                )
            }

            <div className="shared-moments-list">

                {visible.map(row => {
                    const category = categories.find(
                        item => item.id === row.category
                    );

                    const CategoryIcon =
                        category?.icon || HeadingIcon;

                    const completed = row.status === 'completed';

                    const pending = view.operations.find(
                        op => op.entityId === row.id
                    );

                    const rowLocked = Boolean(
                        pending && (
                            pending.attemptedAt ||
                            pending.status === 'conflict' ||
                            pending.operation === 'delete'
                        )
                    );

                    const editing =
                        form?.row?.id === row.id;

                    return (
                        <article
                            key={row.id}
                            data-shared-entity-id={row.id}
                            className={`shared-plan-card ${completed ? 'is-completed' : ''
                                } ${editing ? 'is-editing' : ''}`}
                        >
                            <div className="shared-plan-card-top">

                                <div className="shared-plan-category-icon">
                                    <CategoryIcon size={23} />
                                </div>

                                <div className="shared-plan-card-heading">
                                    <small>{category?.label}</small>
                                    <h4>{row.title}</h4>
                                </div>

                                <span className={`shared-plan-badge ${completed ? 'completed' : ''
                                    }`}>
                                    {isWish
                                        ? completed
                                            ? 'Cumplido'
                                            : 'Pendiente'
                                        : dateCountdown(row)}
                                </span>

                            </div>

                            {row.description && (
                                <p className="shared-plan-description">
                                    {row.description}
                                </p>
                            )}

                            <div className="shared-plan-details">

                                <span>
                                    <CalendarDays size={15} />
                                    {formatDate(row.date)}
                                </span>

                                {!isWish && row.annual && (
                                    <span>
                                        <Repeat size={15} />
                                        Cada año
                                    </span>
                                )}

                                {!isWish && row.reminder_enabled && (
                                    <span>
                                        <Bell size={15} />
                                        Aviso configurado: {row.reminder_time}
                                    </span>
                                )}

                            </div>

                            {pending && (
                                <span className="shared-plan-sync-badge">

                                    {pending.status === 'conflict'
                                        ? 'Requiere revisión'
                                        : pending.operation === 'create'
                                            ? 'Creación pendiente'
                                            : pending.operation === 'delete'
                                                ? 'Eliminación pendiente'
                                                : 'Edición pendiente'}

                                </span>
                            )}

                            <div className="shared-moment-author">
                                <Heart size={13} />

                                {row.author_id === accountId
                                    ? 'Compartido por ti'
                                    : `Compartido por ${partnerName}`}
                            </div>

                            {canWrite &&
                                row.author_id === accountId && (
                                    <div className="shared-plan-actions">

                                        {isWish && (
                                            <button
                                                type="button"
                                                className="plan-primary-action"
                                                disabled={actionsDisabled || rowLocked}
                                                onClick={() => toggleWish(row)}
                                            >
                                                {completed
                                                    ? <RotateCcw size={16} />
                                                    : <CheckCircle2 size={16} />
                                                }

                                                {completed
                                                    ? 'Reabrir'
                                                    : 'Cumplir deseo'}
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            disabled={actionsDisabled || rowLocked}
                                            onClick={() => setForm({ row })}
                                        >
                                            <Pencil size={15} />
                                            Editar
                                        </button>

                                        <button
                                            type="button"
                                            className="plan-delete"
                                            disabled={actionsDisabled || rowLocked}
                                            onClick={() => setDeleting(row)}
                                        >
                                            <Trash2 size={15} />
                                            Eliminar
                                        </button>

                                        {pending?.status === 'pending' &&
                                            !pending.attemptedAt && (
                                                <button
                                                    type="button"
                                                    className="plan-undo"
                                                    disabled={actionsDisabled}
                                                    onClick={() => undoChange(pending)}
                                                >
                                                    <RotateCcw size={15} />
                                                    Deshacer
                                                </button>
                                            )
                                        }

                                    </div>
                                )
                            }
                        </article>
                    );
                })}

            </div>

            {conflictChoice && (
                <ConfirmDialog
                    open={true}
                    title="Resolver conflicto"
                    message={
                        conflictChoice.decision === 'copy'
                            ? 'Se conservará la versión compartida y tus cambios se guardarán como un nuevo registro.'
                            : 'Se descartarán tus cambios locales y se conservará la versión compartida.'
                    }
                    confirmText={
                        conflictChoice.decision === 'copy'
                            ? 'Guardar copia'
                            : 'Conservar versión compartida'
                    }
                    danger={conflictChoice.decision !== 'copy'}
                    onConfirm={resolveConflict}
                    onCancel={() => setConflictChoice(null)}
                >
                    {conflictChoice.operation.payload && (
                        <div className="moment-pending-entry">
                            <small>Tu versión local</small>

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

            {deleting && (
                <ConfirmDialog
                    open={true}
                    title={`Eliminar ${singular}`}
                    message={`¿Deseas eliminar "${deleting.title}" del espacio compartido?`}
                    confirmText="Eliminar"
                    onConfirm={confirmDelete}
                    onCancel={() => setDeleting(null)}
                />
            )}

            {celebration && createPortal(
                <div className="shared-plan-celebration-overlay">
                    <motion.div
                        className="shared-plan-celebration"
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Deseo cumplido"
                    >
                        <button
                            type="button"
                            aria-label="Cerrar celebración"
                            onClick={() => setCelebration(null)}
                        >
                            <X size={20} />
                        </button>

                        <motion.div
                            className="shared-plan-celebration-heart"
                            animate={{
                                scale: [0.6, 1.2, 1, 1.12, 1]
                            }}
                            transition={{ duration: 1.2 }}
                        >
                            <Heart size={58} fill="currentColor" />
                        </motion.div>

                        <h2>¡Lo conseguimos!</h2>
                        <p>{celebration.title}</p>
                        <small>Un sueño menos, un recuerdo más.</small>
                    </motion.div>
                </div>,
                document.body
            )}

        </section>
    );
}
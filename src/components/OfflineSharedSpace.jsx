import { uiT, uiFmt } from "../services/i18n";
import {
    useEffect,
    useState,
    useRef
} from 'react';

import {
    getOfflineMomentOperations,
    queueOfflineMoment,
    cancelOfflineMomentOperation
} from '../services/sharedMomentOperationsService';

import SharedSpaceSections from './SharedSpaceSections';

import {
    WifiOff,
    Camera,
    CalendarDays,
    Heart
} from 'lucide-react';

import {
    getCachedSharedSpaces,
    getCachedSharedMoments
} from '../services/sharedSpaceCacheService';

import SharedEditorCard from './SharedEditorCard';

import SharedMomentFeedback, {
    useMomentFeedback
} from './SharedMomentFeedback';

import SharedMomentFilters, {
    DEFAULT_MOMENT_FILTERS,
    filterSharedMoments
} from './SharedMomentFilters';

import {
    Pencil,
    Trash2,
    Undo2,
    Clock3
} from 'lucide-react';

import '../styles/shared-moments.css';
import '../styles/shared-space-sections.css';


function CachedPhoto({ photo, title }) {
    const [url, setUrl] = useState('');

    useEffect(() => {
        if (!(photo instanceof Blob)) return;

        const objectUrl = URL.createObjectURL(photo);

        setUrl(objectUrl);

        return () => {
            URL.revokeObjectURL(objectUrl);
        };
    }, [photo]);

    if (!url) return null;

    return (
        <img
            className="shared-offline-photo"
            src={url}
            alt={title}
            loading="lazy"
        />
    );
}

function OfflineMomentForm({
    moment,
    onSave,
    onCancel
}) {
    const today = new Date();

    const localDate = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, '0'),
        String(today.getDate()).padStart(2, '0')
    ].join('-');

    const [title, setTitle] = useState(
        moment?.title ?? ''
    );

    const [description, setDescription] = useState(
        moment?.description ?? ''
    );

    const [date, setDate] = useState(
        moment?.date ?? localDate
    );

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const lock = useRef(false);

    async function handleSubmit(event) {
        event.preventDefault();

        if (lock.current) return;

        lock.current = true;
        setSaving(true);
        setError('');

        try {
            await onSave({
                title,
                description,
                date
            });
        } catch (err) {
            setError(err.message);
        } finally {
            lock.current = false;
            setSaving(false);
        }
    }

    return (
        <form
            className="shared-moment-form"
            onSubmit={handleSubmit}
        >
            <h4>
                {moment
                    ? uiT('Editar recuerdo')
                    : uiT('Nuevo recuerdo')}
            </h4>

            <label>{uiT("Título")}<input
                    type="text"
                    maxLength={100}
                    value={title}
                    onChange={event =>
                        setTitle(event.target.value)
                    }
                    disabled={saving}
                    required
                />
            </label>

            <label>{uiT("Fecha")}<input
                    type="date"
                    value={date}
                    onChange={event =>
                        setDate(event.target.value)
                    }
                    disabled={saving}
                    required
                />
            </label>

            <label>{uiT("Descripción")}<textarea
                    rows={4}
                    maxLength={3000}
                    value={description}
                    onChange={event =>
                        setDescription(event.target.value)
                    }
                    disabled={saving}
                />
            </label>

            {error && (
                <p className="shared-moments-error">
                    {error}
                </p>
            )}

            <div className="shared-moment-form-actions">

                <button
                    type="button"
                    className="shared-moment-cancel"
                    onClick={onCancel}
                    disabled={saving}
                >{uiT("Cancelar")}</button>

                <button
                    type="submit"
                    className="shared-moment-save"
                    disabled={saving || !title.trim()}
                >{uiT("Guardar pendiente")}</button>

            </div>
        </form>
    );
}

function CachedMoments({ accountId, space }) {
    const [result, setResult] = useState(null);
    const [operations, setOperations] = useState([]);
    const [error, setError] = useState('');

    const [revision, setRevision] = useState(0);
    const [form, setForm] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [busy, setBusy] = useState(false);

    const [filters, setFilters] = useState({
        ...DEFAULT_MOMENT_FILTERS
    });

    const { notice, notify, dismiss } =
        useMomentFeedback();

    const editable = space.status === 'active';

    const context = {
        accountId,
        coupleId: space.coupleId
    };

    useEffect(() => {
        let active = true;

        Promise.all([
            getCachedSharedMoments(context),
            getOfflineMomentOperations(context)
        ])
            .then(([data, pending]) => {
                if (!active) return;

                setResult(data);
                setOperations(pending);
            })
            .catch(err => {
                if (active) setError(err.message);
            });

        return () => {
            active = false;
        };
    }, [accountId, space.coupleId, revision]);

    function refresh() {
        setRevision(value => value + 1);
    }

    async function saveMoment(values) {
        await queueOfflineMoment({
            ...context,
            momentId: form?.moment?.id,
            operation: form?.moment ? 'update' : 'create',
            values
        });

        notify(
            form?.moment
                ? 'Recuerdo actualizado'
                : 'Nuevo recuerdo guardado',
            'Se sincronizará al recuperar internet.',
            'pending'
        );

        setForm(null);
        refresh();
    }

    async function deleteMoment(momentId) {
        if (busy) return;

        setBusy(true);
        setError('');

        try {
            await queueOfflineMoment({
                ...context,
                momentId,
                operation: 'delete'
            });

            const localDraft = operations.some(op =>
                op.entityId === momentId &&
                op.operation === 'create'
            );

            notify(
                localDraft
                    ? 'Borrador eliminado'
                    : 'Eliminación guardada',
                localDraft
                    ? 'El recuerdo local fue eliminado.'
                    : 'Se sincronizará al recuperar internet.',
                localDraft ? 'success' : 'pending'
            );

            setDeleting(null);
            refresh();

        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    async function cancelChange(momentId) {
        if (busy) return;

        setBusy(true);
        setError('');

        try {
            await cancelOfflineMomentOperation({
                ...context,
                momentId
            });

            notify(
                'Cambio deshecho',
                'Se ha descartado el cambio local.'
            );

            refresh();

        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    if (!result) {
        return (
            <p>
                {error || uiT('Cargando recuerdos locales...')}
            </p>
        );
    }

    const photos = new Map(
        result.photos.map(item => [
            item.momentId,
            item.photo
        ])
    );

    const pending = new Map(
        operations.map(op => [op.entityId, op])
    );

    const records = new Map(
        result.moments.map(moment => [
            moment.id,
            { ...moment }
        ])
    );

    for (const op of operations) {
        if (op.operation === 'create') {
            records.set(op.entityId, {
                ...op.payload,
                id: op.entityId,
                author_id: accountId,
                photo_path: null
            });
        }

        if (
            op.operation === 'update' &&
            records.has(op.entityId)
        ) {
            records.set(op.entityId, {
                ...records.get(op.entityId),
                ...op.payload
            });
        }
    }

    const moments = [...records.values()];

    const visibleMoments = filterSharedMoments(
        moments,
        filters,
        accountId
    );

    return (
        <section className="shared-moments">

            <div className="shared-moments-header">
                <Camera size={23} />

                <div className="shared-moments-heading">
                    <h3>{uiT("Recuerdos guardados")}</h3>

                    <p>
                        {moments.length}{uiT(" recuerdos locales")}</p>
                </div>
            </div>

            {operations.length > 0 && (
                <div className="shared-offline-banner">
                    {operations.length}{uiT(" cambios pendientes de sincronización.")}</div>
            )}

            {error && (
                <p className="shared-moments-error">
                    {error}
                </p>
            )}

            {editable && (
                <button
                    type="button"
                    className="shared-moment-new"
                    disabled={busy || Boolean(form)}
                    onClick={() => setForm({ moment: null })}
                >{uiT("+ Nuevo recuerdo")}</button>
            )}

            {form && (
                <SharedEditorCard
                    title={
                        form.moment
                            ? uiT('Editar recuerdo')
                            : uiT('Nuevo recuerdo')
                    }
                    offline
                >
                    <OfflineMomentForm
                        key={form.moment?.id || 'new'}
                        moment={form.moment}
                        onSave={saveMoment}
                        onCancel={() => setForm(null)}
                    />
                </SharedEditorCard>
            )}

            <SharedMomentFilters
                filters={filters}
                onChange={setFilters}
                count={visibleMoments.length}
                disabled={Boolean(form) || Boolean(deleting) || busy}
            />

            <SharedMomentFeedback
                notice={notice}
                onClose={dismiss}
            />

            <div className="shared-moments-list">

                {visibleMoments.length === 0 && (
                    <div className="shared-moments-empty">
                        <Heart size={30} />
                        <h4>{uiT("No encontramos recuerdos")}</h4>
                        <p>{uiT("Prueba con otra búsqueda o fecha.")}</p>
                    </div>
                )}

                {visibleMoments.map(moment => {
                    const op = pending.get(moment.id);

                    const own =
                        moment.author_id === accountId;

                    const removed =
                        op?.operation === 'delete';

                    const editing = form?.moment?.id === moment.id;

                    const waitingConfirmation =
                        Boolean(op?.attemptedAt) &&
                        op?.status !== 'conflict';

                    return (
                        <article
                            className={`shared-moment-card ${editing ? 'is-editing' : ''
                                }`}
                            key={moment.id}
                            data-shared-entity-id={moment.id}
                        >
                            <div className="shared-moment-date">
                                <CalendarDays size={14} />
                                {moment.date}
                            </div>

                            <h4>{moment.title}</h4>

                            {moment.description && (
                                <p>{moment.description}</p>
                            )}

                            {photos.has(moment.id) && (
                                <CachedPhoto
                                    photo={photos.get(moment.id)}
                                    title={moment.title}
                                />
                            )}

                            <div className="shared-moment-author">
                                <Heart size={13} />

                                {own
                                    ? uiT('Compartido por ti')
                                    : uiFmt("Compartido por {{0}}",(space.partnerName ||
                                    'tu persona especial'))
                                }
                            </div>

                            {op && (
                                <div
                                    className={`moment-pending-chip ${op.status === 'conflict'
                                        ? 'has-conflict'
                                        : ''
                                        }`}
                                >
                                    <Clock3 size={14} />

                                    {op.status === 'conflict'
                                        ? uiT('Cambio en conflicto')
                                        : waitingConfirmation
                                            ? uiT('Esperando confirmación')
                                            : removed
                                                ? uiT('Eliminación pendiente')
                                                : op.operation === 'create'
                                                    ? uiT('Creación pendiente')
                                                    : uiT('Edición pendiente')
                                    }
                                </div>
                            )}

                            {editable && own && (
                                <div className="shared-moment-action-bar">

                                    {!removed && (
                                        <>
                                            <button
                                                type="button"
                                                className="shared-moment-edit"
                                                disabled={
                                                    busy ||
                                                    Boolean(form) ||
                                                    Boolean(deleting) ||
                                                    Boolean(op?.attemptedAt)
                                                }
                                                onClick={() =>
                                                    setForm({ moment })
                                                }
                                            >
                                                <Pencil size={15} />{uiT("Editar")}</button>

                                            <button
                                                type="button"
                                                className="shared-moment-edit"
                                                disabled={
                                                    busy ||
                                                    Boolean(form) ||
                                                    Boolean(deleting) ||
                                                    Boolean(op?.attemptedAt)
                                                }
                                                onClick={() =>
                                                    setDeleting(moment.id)
                                                }
                                            >
                                                <Trash2 size={15} />{uiT("Eliminar")}</button>
                                        </>
                                    )}

                                    {op && (
                                        <button
                                            type="button"
                                            className="shared-moment-undo"
                                            disabled={
                                                busy ||
                                                Boolean(form) ||
                                                Boolean(deleting) ||
                                                waitingConfirmation
                                            }
                                            onClick={() => cancelChange(moment.id)}
                                        >
                                            <Undo2 size={15} />

                                            {op.status === 'conflict'
                                                ? uiT('Descartar cambio')
                                                : uiT('Deshacer cambio')}
                                        </button>
                                    )}

                                </div>
                            )}

                            {editable && deleting === moment.id && (
                                <div className="shared-moment-form">

                                    <p>{uiT("¿Confirmar la eliminación de este recuerdo?")}</p>

                                    <div className="shared-moment-form-actions">

                                        <button
                                            type="button"
                                            className="shared-moment-cancel"
                                            onClick={() =>
                                                setDeleting(null)
                                            }
                                            disabled={busy}
                                        >{uiT("Cancelar")}</button>

                                        <button
                                            type="button"
                                            className="shared-moment-save"
                                            disabled={busy}
                                            onClick={() =>
                                                deleteMoment(moment.id)
                                            }
                                        >{uiT("Confirmar")}</button>

                                    </div>
                                </div>
                            )}

                        </article>
                    );
                })}

            </div>
        </section>
    );
}

export default function OfflineSharedSpace({
    accountId,
    historyOnly = false,
    notificationTarget = null,
    onNotificationHandled
}) {
    const [spaces, setSpaces] = useState(null);
    const [selected, setSelected] = useState(null);
    const [error, setError] = useState('');
    const [historyOpen, setHistoryOpen] = useState(false);

    useEffect(() => {
        let active = true;

        getCachedSharedSpaces(accountId)
            .then(data => {
                if (!active) return;

                const available = historyOnly
                    ? data.filter(space =>
                        space.status === 'ended'
                    )
                    : data;

                const preferred = !historyOnly &&
                    notificationTarget?.accountId === accountId
                    ? available.find(space =>
                        space.coupleId === notificationTarget.coupleId &&
                        space.status === 'active'
                    )
                    : null;

                setSpaces(available);

                setSelected(current =>
                    preferred?.coupleId ??
                    (
                        available.some(space => space.coupleId === current)
                            ? current
                            : available[0]?.coupleId ?? null
                    )
                );
            })
            .catch(err => {
                if (active) {
                    setError(
                        err.message ||
                        uiT('No se pudo consultar la copia local.')
                    );
                }
            });

        return () => {
            active = false;
        };
    }, [accountId, historyOnly, notificationTarget]);

    const currentSpace = spaces?.find(
        space => space.coupleId === selected
    );

    if (historyOnly && !spaces?.length) {
        return null;
    }

    return (
        <div className="shared-sections-detail">

            {historyOnly ? (
                <button
                    type="button"
                    className="shared-history-toggle"
                    aria-expanded={historyOpen}
                    onClick={() =>
                        setHistoryOpen(value => !value)
                    }
                >
                    <Clock3 size={22} />

                    <div>
                        <strong>{uiT("Historial compartido")}</strong>
                        <small>{uiT("Recuerdos conservados · Solo lectura")}</small>
                    </div>

                    <span>
                        {historyOpen ? '−' : '+'}
                    </span>
                </button>
            ) : (
                <div className="shared-offline-banner">
                    <WifiOff size={22} />

                    <div>
                        <strong>{uiT("Modo sin conexión")}</strong>

                        <p>{uiT("Puedes consultar tus recuerdos y guardar cambios localmente.")}</p>
                    </div>
                </div>
            )}

            {(!historyOnly || historyOpen) && (
                <>
                    {error ? (
                        <p className="shared-moments-error">
                            {error}
                        </p>
                    ) : !spaces ? (
                        <p>{uiT("Cargando recuerdos...")}</p>
                    ) : spaces.length === 0 ? (
                        <div className="shared-moments-empty">
                            <p>{uiT("Conéctate primero a internet para descargar tus recuerdos.")}</p>
                        </div>
                    ) : (
                        <>
                            {spaces.length > 1 && (
                                <select
                                    className="shared-offline-select"
                                    value={selected ?? ''}
                                    aria-label={uiT("Seleccionar historial")}
                                    onChange={event =>
                                        setSelected(event.target.value)
                                    }
                                >
                                    {spaces.map(space => (
                                        <option
                                            key={space.coupleId}
                                            value={space.coupleId}
                                        >
                                            {space.partnerName}

                                            {space.status === 'ended'
                                                ? uiT(' · Finalizado')
                                                : ''}
                                        </option>
                                    ))}
                                </select>
                            )}

                            {currentSpace?.status === 'ended' && (
                                <div className="shared-history-notice">
                                    <strong>{uiT("Historial con ")}{currentSpace.partnerName}
                                    </strong>

                                    <small>{uiT("Vinculación finalizada · Solo lectura")}</small>
                                </div>
                            )}

                            {currentSpace && (
                                <SharedSpaceSections
                                    key={`${accountId}:${selected}`}
                                    accountId={accountId}
                                    coupleId={currentSpace.coupleId}
                                    partnerName={currentSpace.partnerName}
                                    offline={true}
                                    readOnly={
                                        historyOnly ||
                                        currentSpace.status !== 'active'
                                    }
                                    renderMoments={() => (
                                        <CachedMoments
                                            key={`${accountId}:${selected}`}
                                            accountId={accountId}
                                            space={currentSpace}
                                        />
                                    )}
                                    notificationTarget={
                                        !historyOnly &&
                                            currentSpace.status === 'active' &&
                                            notificationTarget?.coupleId === currentSpace.coupleId
                                            ? notificationTarget
                                            : null
                                    }
                                    onNotificationHandled={onNotificationHandled}
                                />
                            )}
                        </>
                    )}
                </>
            )}

        </div>
    );
}
import {
    useEffect,
    useRef,
    useState
} from 'react';

import { useLiveQuery } from 'dexie-react-hooks';
import SharedEditorCard from './SharedEditorCard';

import {
    Mail,
    MailOpen,
    Lock,
    Plus,
    CalendarDays,
    Send,
    Pencil,
    Trash2,
    RefreshCw,
    WifiOff,
    Clock3,
    XCircle
} from 'lucide-react';

import LetterForm from './LetterForm';

import {
    LetterEnvelope
} from './LetterPresentation';

import LetterReader from './LetterFlightReader';

import ConfirmDialog from './ConfirmDialog';

import SharedMomentFilters, {
    DEFAULT_PLAN_FILTERS,
    filterSharedMoments
} from './SharedMomentFilters';

import SharedMomentFeedback, {
    useMomentFeedback
} from './SharedMomentFeedback';

import {
    letterTemplates
} from '../services/letterTemplates';

import {
    subscribeToNetwork
} from '../services/networkService';

import {
    getLocalSharedLetters,
    saveSharedLetterDraft,
    queueSharedLetter,
    discardSharedLetter,
    syncSharedLetters,
    readSharedLetter,
    rejectReceivedLetter
} from '../services/sharedLetterCacheService';

import '../styles/shared-moments.css';
import '../styles/special-letters.css';
import '../styles/shared-letters.css';

function toCard(row, accountId) {
    if (row.draft) {
        return {
            ...row.draft,

            id: row.remoteId,

            author_id: accountId,
            created_at: row.createdAt,

            date:
                row.draft.openDate ||
                row.createdAt.slice(0, 10),

            description:
                `${row.draft.sender} ${row.draft.recipient}`,

            category: row.draft.templateId,

            status: row.localState,

            localRow: row
        };
    }

    const letter = row.snapshot;

    const status = letter.rejected_at
        ? 'rejected'
        : letter.opened_at
            ? 'opened'
            : letter.opens_at &&
                Date.parse(letter.opens_at) > Date.now()
                ? 'future'
                : 'sealed';

    return {
        ...letter,

        templateId: letter.template_id,
        sender: letter.sender_name,
        recipient: letter.recipient_name,
        openDate: letter.open_date,

        date:
            letter.open_date ||
            letter.created_at.slice(0, 10),

        description:
            `${letter.sender_name} ${letter.recipient_name}`,

        category: letter.template_id,
        status,

        localRow: row
    };
}

function formatDate(value) {
    if (!value) return '';

    return new Date(
        `${value.slice(0, 10)}T12:00:00`
    ).toLocaleDateString('es-PE', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
}

export default function SharedLetters({
    accountId,
    coupleId,
    partnerName,
    ownName = '',
    readOnly = false
}) {
    const context = { accountId, coupleId };

    const rows = useLiveQuery(
        () => getLocalSharedLetters(context),
        [accountId, coupleId]
    );

    const [connected, setConnected] = useState(null);
    const [form, setForm] = useState(null);
    const [reading, setReading] = useState(null);
    const [confirmation, setConfirmation] = useState(null);
    const [busy, setBusy] = useState(false);
    const [clock, setClock] = useState(0);

    const [filters, setFilters] = useState({
        ...DEFAULT_PLAN_FILTERS
    });

    const lock = useRef(false);
    const mounted = useRef(false);

    const { notice, notify, dismiss } =
        useMomentFeedback();

    useEffect(() => {
        mounted.current = true;

        const unsubscribe = subscribeToNetwork(
            setConnected
        );

        const interval = setInterval(
            () => setClock(value => value + 1),
            30000
        );

        return () => {
            mounted.current = false;

            unsubscribe();
            clearInterval(interval);
        };
    }, []);

    useEffect(() => {
        if (connected !== true) return;

        syncSharedLetters({
            accountId,
            activeCoupleId: readOnly
                ? null
                : coupleId
        }).catch(error => {
            if (mounted.current) {
                notify(
                    'No se pudo actualizar',
                    error.message,
                    'error'
                );
            }
        });

    }, [connected, accountId, coupleId, readOnly]);

    async function run(action) {
        if (lock.current) return;

        lock.current = true;
        setBusy(true);

        try {
            await action();
            if (!readOnly) {
                window.dispatchEvent(
                    new Event('thetime:shared-reminders-changed')
                );
            }
        } catch (error) {
            if (mounted.current) {
                notify(
                    'No se pudo completar',
                    error.message,
                    'error'
                );
            }
        } finally {
            lock.current = false;

            if (mounted.current) {
                setBusy(false);
            }
        }
    }

    async function refresh() {
        await run(async () => {
            await syncSharedLetters({
                accountId,
                activeCoupleId: readOnly
                    ? null
                    : coupleId,
                force: true
            });

            if (mounted.current) {
                notify(
                    'Buzón actualizado',
                    'Se verificaron las cartas y los envíos pendientes.'
                );
            }
        });
    }

    async function saveDraft(values) {
        if (lock.current) {
            throw new Error(
                'Espera a que termine la operación.'
            );
        }

        lock.current = true;
        setBusy(true);

        try {
            await saveSharedLetterDraft({
                ...context,

                letterId:
                    form?.row?.remoteId || null,

                values
            });

            if (mounted.current) {
                setForm(null);

                notify(
                    'Borrador guardado',
                    'Puedes editarlo o enviarlo cuando quieras.'
                );
            }
        } finally {
            lock.current = false;

            if (mounted.current) {
                setBusy(false);
            }
        }
    }

    async function confirmAction() {
        if (!confirmation) return;

        const selected = confirmation;

        await run(async () => {
            const options = {
                ...context,
                letterId: selected.row.remoteId
            };

            if (selected.type === 'send') {
                await queueSharedLetter(options);

                if (mounted.current) {
                    setConfirmation(null);

                    notify(
                        'Carta preparada',
                        'Se enviará cuando haya conexión.',
                        'pending'
                    );
                }

                if (connected === true) {
                    await syncSharedLetters({
                        accountId,
                        activeCoupleId: coupleId,
                        force: true
                    });
                }

            } else if (selected.type === 'discard') {
                await discardSharedLetter(options);

                if (mounted.current) {
                    notify(
                        'Borrador eliminado',
                        'La carta local fue descartada.'
                    );
                }

            } else {
                await rejectReceivedLetter(options);

                if (mounted.current) {
                    notify(
                        'Carta rechazada',
                        'Su contenido permanecerá cerrado.'
                    );
                }
            }

            if (mounted.current) {
                setConfirmation(null);
            }
        });
    }

    async function read(row) {
        await run(async () => {
            const letter = await readSharedLetter({
                ...context,
                letterId: row.remoteId
            });

            if (mounted.current) {
                setReading(letter);
            }
        });
    }

    const cards = (rows || []).map(
        row => toCard(row, accountId)
    );

    const visible = filterSharedMoments(
        cards,
        filters,
        accountId
    );

    const received = cards.filter(
        item => item.author_id !== accountId
    ).length;

    const sent = cards.filter(
        item =>
            item.author_id === accountId &&
            item.localRow.localState === 'synced'
    ).length;

    const pending = cards.filter(
        item => item.status === 'queued'
    ).length;

    return (
        <section
            className="shared-moments shared-letter-box"
            aria-busy={busy || rows === undefined}
        >
            <SharedMomentFeedback
                notice={notice}
                onClose={dismiss}
            />

            <div className="shared-moments-header">

                <div className="shared-moments-icon">
                    <Mail size={24} />
                </div>

                <div className="shared-moments-heading">
                    <h3>Cartas y mensajes</h3>
                    <p>Palabras que merecen quedarse</p>
                </div>

                <button
                    type="button"
                    className="shared-moments-refresh"
                    aria-label="Actualizar cartas"
                    disabled={
                        busy || connected !== true
                    }
                    onClick={refresh}
                >
                    <RefreshCw size={18} />
                </button>
            </div>

            {connected === false && (
                <div className="shl-offline">
                    <WifiOff size={17} />

                    <span>
                        Sin conexión. Tus borradores
                        y cartas descargadas están disponibles.
                    </span>
                </div>
            )}

            {readOnly && (
                <div className="shl-offline">
                    Vinculación finalizada.
                    No puedes enviar cartas nuevas.
                </div>
            )}

            <div className="shl-stats">

                <div>
                    <Mail size={20} />
                    <strong>{received}</strong>
                    <small>Recibidas</small>
                </div>

                <div>
                    <Send size={20} />
                    <strong>{sent}</strong>
                    <small>Enviadas</small>
                </div>

                <div>
                    <Clock3 size={20} />
                    <strong>{pending}</strong>
                    <small>Pendientes</small>
                </div>

            </div>

            {!readOnly && (
                <button
                    type="button"
                    className="lf-save"
                    disabled={
                        busy || rows === undefined || Boolean(form)
                    }
                    onClick={() => {
                        setForm({ row: null });
                    }}
                >
                    <Plus size={20} />
                    Escribir una carta
                </button>
            )}

            {cards.length > 0 && (
                <>
                    <SharedMomentFilters
                        filters={filters}
                        onChange={setFilters}
                        count={visible.length}
                        disabled={busy || Boolean(form)}
                        singular="carta"
                        plural="cartas"
                        defaultFilters={DEFAULT_PLAN_FILTERS}
                        categoryOptions={
                            letterTemplates.map(item => ({
                                id: item.id,
                                label: item.name
                            }))
                        }
                        statusOptions={[
                            {
                                id: 'draft',
                                label: 'Borradores'
                            },
                            {
                                id: 'queued',
                                label: 'Envíos pendientes'
                            },
                            {
                                id: 'future',
                                label: 'Futuras'
                            },
                            {
                                id: 'sealed',
                                label: 'Por abrir'
                            },
                            {
                                id: 'opened',
                                label: 'Abiertas'
                            },
                            {
                                id: 'rejected',
                                label: 'Rechazadas'
                            }
                        ]}
                    />

                    <small className="shl-filter-note">
                        Los filtros de fecha utilizan la fecha
                        de apertura o, si no existe, la de creación.
                    </small>
                </>
            )}

            {rows === undefined ? (
                <p className="shared-moments-empty">
                    Cargando tus cartas...
                </p>
            ) : visible.length === 0 && !form ? (
                <div className="sl-empty">
                    <Mail size={38} />
                    <h3>
                        {cards.length
                            ? 'No hay coincidencias'
                            : 'Su historia comienza aquí'}
                    </h3>
                    <p>
                        {cards.length
                            ? 'Prueba con otros filtros.'
                            : 'Todavía no tienen cartas compartidas.'}
                    </p>
                </div>
            ) : (
                <div className="sl-list">

                    {visible.map(letter => {
                        const row = letter.localRow;

                        const own =
                            letter.author_id === accountId;

                        const local =
                            row.localState !== 'synced';

                        const canDiscard =
                            row.localState === 'draft' ||
                            (
                                row.localState === 'queued' &&
                                !row.attemptedAt
                            );

                        const canRead =
                            own ||
                            (
                                letter.status !== 'future' &&
                                letter.status !== 'rejected'
                            );

                        const labels = {
                            draft: 'Borrador local',
                            queued: readOnly
                                ? 'Envío no confirmado'
                                : 'Pendiente de envío',
                            future: 'Carta futura',
                            sealed: own
                                ? 'Enviada'
                                : 'Por abrir',
                            opened: 'Abierta',
                            rejected: 'Rechazada'
                        };

                        const StatusIcon =
                            letter.status === 'future'
                                ? Lock
                                : letter.status === 'opened'
                                    ? MailOpen
                                    : letter.status === 'rejected'
                                        ? XCircle
                                        : local
                                            ? Clock3
                                            : Mail;

                        return (
                            <article
                                key={row.id}
                                className="sl-card"
                                data-shared-entity-id={row.remoteId}
                            >
                                <div className="sl-card-envelope">
                                    <LetterEnvelope
                                        letter={letter}
                                        opened={
                                            letter.status === 'opened'
                                        }
                                    />
                                </div>

                                <div className="sl-card-info">

                                    <span className="sl-status">
                                        <StatusIcon size={14} />

                                        {labels[letter.status]}
                                    </span>

                                    <h3>{letter.title}</h3>

                                    <p>
                                        De {letter.sender}
                                        {' para '}
                                        {letter.recipient}
                                    </p>

                                    <span className="sl-date">
                                        <CalendarDays size={13} />

                                        {formatDate(letter.date)}
                                    </span>

                                    <small className="shl-direction">
                                        {own
                                            ? 'Escrita por ti'
                                            : 'Recibida de tu pareja'}
                                    </small>

                                    {row.lastError && (
                                        <small className="shl-pending">
                                            {row.lastError}
                                        </small>
                                    )}

                                </div>

                                <div className="sl-card-actions">

                                    {canRead && (
                                        <button
                                            type="button"
                                            className="sl-open-button"
                                            disabled={
                                                busy ||
                                                Boolean(form)
                                            }
                                            onClick={() => read(row)}
                                        >
                                            <MailOpen size={16} />

                                            {local
                                                ? 'Vista previa'
                                                : 'Leer'}
                                        </button>
                                    )}

                                    {row.localState === 'draft' &&
                                        !readOnly && (
                                            <>
                                                <button
                                                    type="button"
                                                    aria-label="Editar borrador"
                                                    disabled={busy || Boolean(form)}
                                                    onClick={() =>
                                                        setForm({ row })
                                                    }
                                                >
                                                    <Pencil size={16} />
                                                </button>

                                                <button
                                                    type="button"
                                                    className="shl-send"
                                                    disabled={
                                                        busy ||
                                                        Boolean(form)
                                                    }
                                                    onClick={() =>
                                                        setConfirmation({
                                                            type: 'send',
                                                            row
                                                        })
                                                    }
                                                >
                                                    <Send size={16} />
                                                    Enviar
                                                </button>
                                            </>
                                        )}

                                    {canDiscard && (
                                        <button
                                            type="button"
                                            className="sl-delete-button"
                                            aria-label="Descartar carta local"
                                            disabled={busy || Boolean(form)}
                                            onClick={() =>
                                                setConfirmation({
                                                    type: 'discard',
                                                    row
                                                })
                                            }
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    )}

                                    {!own &&
                                        !local &&
                                        !letter.opened_at &&
                                        !letter.rejected_at && (
                                            <button
                                                type="button"
                                                className="sl-delete-button"
                                                disabled={
                                                    busy ||
                                                    connected !== true
                                                }
                                                onClick={() =>
                                                    setConfirmation({
                                                        type: 'reject',
                                                        row
                                                    })
                                                }
                                            >
                                                Rechazar
                                            </button>
                                        )}

                                </div>

                            </article>
                        );
                    })}

                </div>
            )}

            {form && (
                <SharedEditorCard
                    title={
                        form.row
                            ? 'Editar borrador'
                            : 'Escribir una carta'
                    }
                    accent="#fb7185"
                    offline={connected === false}
                >
                    <LetterForm
                        key={form.row?.id || 'new-shared-letter'}
                        initialData={form.row?.draft}
                        profile={{
                            name: ownName,
                            specialPersonName: partnerName
                        }}
                        saveLabel="Guardar borrador"
                        onSave={saveDraft}
                        onCancel={() => {
                            if (!lock.current) {
                                setForm(null);
                            }
                        }}
                    />
                </SharedEditorCard>
            )}

            {reading && (
                <LetterReader
                    key={reading.id}
                    letter={reading}
                    onClose={() => setReading(null)}
                />
            )}

            <ConfirmDialog
                open={Boolean(confirmation)}
                title={
                    confirmation?.type === 'send'
                        ? '¿Enviar esta carta?'
                        : confirmation?.type === 'reject'
                            ? '¿Rechazar esta carta?'
                            : '¿Descartar la carta?'
                }
                message={
                    confirmation?.type === 'send'
                        ? 'Una vez preparada para enviarse, no podrás modificarla.'
                        : confirmation?.type === 'reject'
                            ? 'No podrás abrir su contenido después de rechazarla.'
                            : 'Se eliminará únicamente la carta local seleccionada.'
                }
                confirmText={
                    confirmation?.type === 'send'
                        ? 'Enviar carta'
                        : 'Confirmar'
                }
                danger={confirmation?.type !== 'send'}
                onConfirm={confirmAction}
                onCancel={() => {
                    if (!lock.current) {
                        setConfirmation(null);
                    }
                }}
            />

        </section>
    );
}
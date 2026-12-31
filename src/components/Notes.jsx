import { uiT, uiLocale } from "../services/i18n";
import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'motion/react';

import {
    Plus, Search, StickyNote, ListChecks,
    Pin, Star, Pencil, Trash2, X,
    CheckCircle2, ArrowUpDown, Sparkles,
    Bell, Clock, AlertTriangle
} from 'lucide-react';

import NoteForm, { noteCategories } from './NoteForm';

import {
    getNotes,
    createNote,
    updateNote,
    deleteNote,
    toggleNotePinned,
    toggleNoteFavorite
} from '../services/noteService';

import '../styles/notes.css';

function NoteReminderBadge({ note }) {
    const [now, setNow] = useState(Date.now());

    useEffect(() => {
        const timer = setInterval(() => {
            setNow(Date.now());
        }, 15000);

        return () => clearInterval(timer);
    }, []);

    if (!note.reminderEnabled) return null;

    const date = new Date(
        `${note.reminderDate}T${note.reminderTime}:00`
    );

    const invalid = Number.isNaN(date.getTime());

    let status = note.reminderStatus || 'configured';

    if (invalid) {
        status = 'error';
    } else if (date.getTime() <= now) {
        status = 'expired';
    }

    const configurations = {
        scheduled: {
            icon: Bell,
            label: uiT('Recordatorio programado')
        },
        configured: {
            icon: Bell,
            label: uiT('Recordatorio configurado')
        },
        expired: {
            icon: Clock,
            label: uiT('Recordatorio vencido')
        },
        error: {
            icon: AlertTriangle,
            label: uiT('Error de recordatorio')
        }
    };

    const config =
        configurations[status] || configurations.configured;

    const Icon = config.icon;

    return (
        <div className={`note-reminder-badge ${status}`}>
            <Icon size={16} />

            <div>
                <strong>{config.label}</strong>

                {!invalid && (
                    <small>
                        {date.toLocaleDateString(uiLocale(), {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                        })}
                        {' · '}
                        {date.toLocaleTimeString(uiLocale(), {
                            hour: '2-digit',
                            minute: '2-digit'
                        })}
                    </small>
                )}

                {status === 'error' && (
                    <small>
                        {note.reminderError ||
                            uiT('Revisa la configuración del aviso.')}
                    </small>
                )}
            </div>
        </div>
    );
}

export default function Notes({
    searchTarget,
    onSearchHandled
}) {
    const notes = useLiveQuery(getNotes, [], []);

    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [category, setCategory] = useState('all');
    const [sort, setSort] = useState('recent');

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [viewing, setViewing] = useState(null);

    const [confirmation, setConfirmation] = useState(null);
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (searchTarget?.type !== 'note') return;

        const note = notes.find(
            item => String(item.id) === String(searchTarget.id)
        );

        if (!note) return;

        setShowForm(false);
        setEditing(null);
        setViewing(note.id);

        onSearchHandled?.();

    }, [searchTarget, notes, onSearchHandled]);

    useEffect(() => {
        if (!toast) return;

        const timer = setTimeout(() => setToast(''), 3500);

        return () => clearTimeout(timer);
    }, [toast]);

    const normalize = value =>
        String(value || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();

    const filteredNotes = notes
        .filter(note => {
            const query = normalize(search.trim());

            const searchable = normalize([
                note.title,
                note.content,
                ...(note.items || []).map(item => item.text)
            ].join(' '));

            if (query && !searchable.includes(query)) return false;

            if (category !== 'all' && note.category !== category) {
                return false;
            }

            if (filter === 'favorites' && !note.favorite) return false;
            if (filter === 'pinned' && !note.pinned) return false;
            if (filter === 'checklists' && note.type !== 'checklist') {
                return false;
            }

            return true;
        })
        .sort((a, b) => {
            if (Boolean(a.pinned) !== Boolean(b.pinned)) {
                return Number(Boolean(b.pinned)) -
                    Number(Boolean(a.pinned));
            }

            if (sort === 'title') {
                return a.title.localeCompare(b.title, 'es');
            }

            if (sort === 'oldest') {
                return String(a.createdAt)
                    .localeCompare(String(b.createdAt));
            }

            return String(b.updatedAt)
                .localeCompare(String(a.updatedAt));
        });

    const totalFavorites = notes.filter(note => note.favorite).length;
    const totalPinned = notes.filter(note => note.pinned).length;

    const selectedNote = notes.find(note => note.id === viewing);

    function getCategoryLabel(id) {
        return noteCategories.find(item => item.id === id)?.label
            || 'Otros';
    }

    function formatDate(date) {
        if (!date) return '';

        return new Date(date).toLocaleDateString(uiLocale(), {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
    }

    function openCreate() {
        setEditing(null);
        setShowForm(true);
        setError('');
    }

    function openEdit(note) {
        setViewing(null);
        setEditing(note);
        setShowForm(true);
        setError('');
    }

    function closeForm() {
        setShowForm(false);
        setEditing(null);
    }

    async function handleSave(data) {
        if (editing) {
            await updateNote(editing.id, data);
            setToast(uiT('Cambios guardados correctamente.'));
        } else {
            await createNote(data);
            setToast(uiT('Nota guardada correctamente.'));
            setFilter('all');
            setCategory('all');
            setSearch('');
        }

        closeForm();
    }

    function requestAction(action, note, item = null) {
        setError('');
        setConfirmation({ action, note, item });
    }

    function getConfirmationTitle() {
        if (!confirmation) return '';

        const { action, note, item } = confirmation;

        switch (action) {
            case 'delete':
                return '¿Eliminar esta nota?';

            case 'pin':
                return note.pinned
                    ? '¿Desfijar esta nota?'
                    : '¿Fijar esta nota?';

            case 'favorite':
                return note.favorite
                    ? '¿Quitar de favoritos?'
                    : '¿Agregar a favoritos?';

            case 'task':
                return item.completed
                    ? '¿Marcar tarea como pendiente?'
                    : '¿Completar esta tarea?';

            default:
                return '¿Confirmar acción?';
        }
    }

    async function confirmAction() {
        if (!confirmation || busy) return;

        const { action, note, item } = confirmation;

        setBusy(true);
        setError('');

        try {
            if (action === 'delete') {
                await deleteNote(note.id);

                if (viewing === note.id) {
                    setViewing(null);
                }

                setToast(uiT('Nota eliminada correctamente.'));
            }

            if (action === 'pin') {
                await toggleNotePinned(note.id);

                setToast(
                    note.pinned ? uiT('Nota desfijada.') : uiT('Nota fijada.')
                );
            }

            if (action === 'favorite') {
                await toggleNoteFavorite(note.id);

                setToast(
                    note.favorite
                        ? uiT('Nota retirada de favoritos.')
                        : uiT('Nota agregada a favoritos.')
                );
            }

            if (action === 'task') {
                const currentNote = notes.find(
                    current => current.id === note.id
                );

                if (!currentNote) {
                    throw new Error('No se encontró la nota.');
                }

                const updatedItems = currentNote.items.map(task =>
                    task.id === item.id
                        ? { ...task, completed: !task.completed }
                        : task
                );

                await updateNote(note.id, {
                    items: updatedItems
                });

                setToast(
                    item.completed
                        ? uiT('Tarea marcada como pendiente.')
                        : uiT('Tarea completada.')
                );
            }

            setConfirmation(null);
        } catch (error) {
            setError(error.message || uiT('No se pudo realizar la acción.'));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="notes-page">
            {showForm ? (
                <NoteForm
                    key={editing?.id || 'new'}
                    initialData={editing}
                    onSave={handleSave}
                    onCancel={closeForm}
                />
            ) : (
                <>
                    <motion.div
                        className="notes-banner"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        <div className="notes-banner-decoration">
                            <StickyNote size={140} strokeWidth={0.8} />
                        </div>

                        <div className="notes-banner-label">
                            <Sparkles size={15} />{uiT("TU ESPACIO CREATIVO")}</div>

                        <h2>{uiT("Ideas que merecen quedarse.")}</h2>

                        <p>{uiT("Guarda tus pensamientos, organiza tus tareas y recuerda lo importante.")}</p>

                        <div className="notes-stats">
                            <div>
                                <strong>{notes.length}</strong>
                                <span>{uiT("Notas")}</span>
                            </div>

                            <div>
                                <strong>{totalPinned}</strong>
                                <span>{uiT("Fijadas")}</span>
                            </div>

                            <div>
                                <strong>{totalFavorites}</strong>
                                <span>{uiT("Favoritas")}</span>
                            </div>
                        </div>
                    </motion.div>

                    <motion.button
                        className="notes-create"
                        whileTap={{ scale: 0.97 }}
                        onClick={openCreate}
                    >
                        <Plus size={21} />{uiT("Crear nueva nota")}</motion.button>

                    <div className="notes-search">
                        <Search size={19} />

                        <input
                            value={search}
                            onChange={event => setSearch(event.target.value)}
                            placeholder={uiT("Buscar entre tus notas...")}
                            aria-label={uiT("Buscar notas")}
                        />

                        {search && (
                            <button
                                onClick={() => setSearch('')}
                                aria-label={uiT("Limpiar búsqueda")}
                            >
                                <X size={17} />
                            </button>
                        )}
                    </div>

                    <div className="notes-filters">
                        {[
                            { id: 'all', label: uiT('Todas') },
                            { id: 'pinned', label: uiT('Fijadas') },
                            { id: 'favorites', label: uiT('Favoritas') },
                            { id: 'checklists', label: uiT('Listas') }
                        ].map(item => (
                            <button
                                key={item.id}
                                className={filter === item.id ? 'active' : ''}
                                onClick={() => setFilter(item.id)}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    <div className="notes-options">
                        <select
                            value={category}
                            onChange={event => setCategory(event.target.value)}
                            aria-label={uiT("Filtrar categoría")}
                        >
                            <option value="all">{uiT("Todas las categorías")}</option>

                            {noteCategories.map(item => (
                                <option key={item.id} value={item.id}>
                                    {item.label}
                                </option>
                            ))}
                        </select>

                        <div className="notes-sort">
                            <ArrowUpDown size={15} />

                            <select
                                value={sort}
                                onChange={event => setSort(event.target.value)}
                                aria-label={uiT("Ordenar notas")}
                            >
                                <option value="recent">{uiT("Recientes")}</option>
                                <option value="oldest">{uiT("Antiguas")}</option>
                                <option value="title">{uiT("Título A-Z")}</option>
                            </select>
                        </div>
                    </div>

                    <div className="notes-results">
                        <span>
                            {filteredNotes.length}{' '}
                            {filteredNotes.length === 1 ? uiT('nota') : uiT('notas')}
                        </span>
                    </div>

                    {error && !confirmation && (
                        <p className="nf-error">{error}</p>
                    )}

                    {filteredNotes.length === 0 ? (
                        <div className="notes-empty">
                            <div className="notes-empty-icon">
                                <StickyNote size={35} />
                            </div>

                            <h3>
                                {notes.length === 0
                                    ? uiT('Tu historia empieza aquí')
                                    : uiT('No encontramos notas')}
                            </h3>

                            <p>
                                {notes.length === 0
                                    ? uiT('Crea tu primera nota y guarda algo importante.')
                                    : uiT('Prueba con otra búsqueda o categoría.')}
                            </p>

                            {notes.length === 0 && (
                                <button onClick={openCreate}>{uiT("Crear mi primera nota")}</button>
                            )}
                        </div>
                    ) : (
                        <div className="notes-grid">
                            <AnimatePresence>
                                {filteredNotes.map(note => {
                                    const items = note.items || [];

                                    const completed = items.filter(
                                        item => item.completed
                                    ).length;

                                    return (
                                        <motion.article
                                            layout
                                            key={note.id}
                                            className="note-card"
                                            style={{
                                                '--card-color':
                                                    note.color || 'var(--accent)'
                                            }}
                                            initial={{ opacity: 0, scale: 0.96 }}
                                            animate={{ opacity: 1, scale: 1 }}
                                            exit={{ opacity: 0, scale: 0.96 }}
                                        >
                                            <div className="note-card-top">
                                                <div className="note-card-icon">
                                                    {note.type === 'checklist'
                                                        ? <ListChecks size={19} />
                                                        : <StickyNote size={19} />}
                                                </div>

                                                <span className="note-card-category">
                                                    {getCategoryLabel(note.category)}
                                                </span>

                                                {note.pinned && (
                                                    <Pin size={15} className="note-pin" />
                                                )}

                                                {note.favorite && (
                                                    <Star size={15} className="note-star" />
                                                )}
                                            </div>

                                            <button
                                                className="note-card-content"
                                                onClick={() => setViewing(note.id)}
                                            >
                                                <h3>{note.title}</h3>

                                                {note.type === 'checklist' ? (
                                                    <div className="note-card-tasks">
                                                        {items.slice(0, 3).map(item => (
                                                            <div
                                                                key={item.id}
                                                                className={item.completed ? 'done' : ''}
                                                            >
                                                                <span>
                                                                    {item.completed ? '✓' : '○'}
                                                                </span>

                                                                {item.text}
                                                            </div>
                                                        ))}

                                                        <small>
                                                            {completed}{uiT(" de ")}{items.length}{uiT(" completadas")}</small>

                                                        <div className="note-progress">
                                                            <div
                                                                style={{
                                                                    width: `${items.length
                                                                        ? completed / items.length * 100
                                                                        : 0
                                                                        }%`
                                                                }}
                                                            />
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <p>{note.content}</p>
                                                )}
                                            </button>

                                            <NoteReminderBadge note={note} />

                                            <div className="note-card-footer">
                                                <small>{formatDate(note.updatedAt)}</small>

                                                <div className="note-card-actions">
                                                    <button
                                                        className={note.pinned ? 'selected' : ''}
                                                        onClick={() => requestAction('pin', note)}
                                                        aria-label={uiT("Fijar o desfijar nota")}
                                                    >
                                                        <Pin size={17} />
                                                    </button>

                                                    <button
                                                        className={note.favorite ? 'selected' : ''}
                                                        onClick={() =>
                                                            requestAction('favorite', note)
                                                        }
                                                        aria-label={uiT("Cambiar favorito")}
                                                    >
                                                        <Star size={17} />
                                                    </button>

                                                    <button
                                                        onClick={() => openEdit(note)}
                                                        aria-label={uiT("Editar nota")}
                                                    >
                                                        <Pencil size={17} />
                                                    </button>

                                                    <button
                                                        className="delete"
                                                        onClick={() => requestAction('delete', note)}
                                                        aria-label={uiT("Eliminar nota")}
                                                    >
                                                        <Trash2 size={17} />
                                                    </button>
                                                </div>
                                            </div>
                                        </motion.article>
                                    );
                                })}
                            </AnimatePresence>
                        </div>
                    )}
                </>
            )}

            <AnimatePresence>
                {selectedNote && (
                    <motion.div
                        className="note-reader-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <motion.div
                            className="note-reader"
                            role="dialog"
                            aria-modal="true"
                            aria-label={uiT("Leer nota")}
                            style={{
                                '--card-color':
                                    selectedNote.color || 'var(--accent)'
                            }}
                            initial={{ y: 25, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                        >
                            <div className="note-reader-top">
                                <span>
                                    {getCategoryLabel(selectedNote.category)}
                                </span>

                                <button
                                    onClick={() => setViewing(null)}
                                    aria-label={uiT("Cerrar nota")}
                                >
                                    <X size={23} />
                                </button>
                            </div>

                            <h2>{selectedNote.title}</h2>

                            <small>{uiT("Actualizada el ")}{formatDate(selectedNote.updatedAt)}
                            </small>

                            {selectedNote.type === 'checklist' ? (
                                <div className="note-reader-tasks">
                                    {(selectedNote.items || []).map(item => (
                                        <label
                                            key={item.id}
                                            className={item.completed ? 'done' : ''}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={item.completed}
                                                onChange={() =>
                                                    requestAction('task', selectedNote, item)
                                                }
                                            />

                                            <span>{item.text}</span>
                                        </label>
                                    ))}
                                </div>
                            ) : (
                                <div className="note-reader-text">
                                    {selectedNote.content}
                                </div>
                            )}

                            <NoteReminderBadge note={selectedNote} />

                            <button
                                className="note-reader-edit"
                                onClick={() => openEdit(selectedNote)}
                            >
                                <Pencil size={18} />{uiT("Editar nota")}</button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {confirmation && (
                    <motion.div
                        className="nf-overlay notes-confirmation"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <motion.div
                            className="nf-dialog"
                            role="dialog"
                            aria-modal="true"
                            aria-label={uiT("Confirmar acción")}
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                            style={{
                                '--note-color':
                                    confirmation.action === 'delete'
                                        ? 'var(--danger)'
                                        : 'var(--accent)'
                            }}
                        >
                            <div className="nf-dialog-icon">
                                {confirmation.action === 'delete'
                                    ? <Trash2 size={27} />
                                    : <CheckCircle2 size={27} />}
                            </div>

                            <h3>{getConfirmationTitle()}</h3>

                            <p>
                                {confirmation.item?.text || confirmation.note.title}
                            </p>

                            {confirmation.action === 'delete' && (
                                <p>{uiT("Esta acción no se puede deshacer.")}</p>
                            )}

                            {error && (
                                <p className="nf-error">{error}</p>
                            )}

                            <div className="nf-dialog-actions">
                                <button
                                    disabled={busy}
                                    onClick={() => {
                                        setConfirmation(null);
                                        setError('');
                                    }}
                                >{uiT("Cancelar")}</button>

                                <button
                                    disabled={busy}
                                    onClick={confirmAction}
                                >
                                    {busy ? uiT('Procesando...') : uiT('Confirmar')}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {toast && (
                    <motion.div
                        key={toast}
                        className="success-toast notes-toast"
                        role="status"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 20 }}
                    >
                        <CheckCircle2 size={21} />
                        <span>{toast}</span>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
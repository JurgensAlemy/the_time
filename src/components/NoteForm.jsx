import { useState } from 'react';
import { motion } from 'motion/react';
import {
    X, StickyNote, ListChecks, Plus,
    Trash2, Save, CheckCircle2, Bell, CalendarDays, Clock
} from 'lucide-react';

import '../styles/notes.css';

export const noteCategories = [
    { id: 'personal', label: 'Personal' },
    { id: 'university', label: 'Estudios' },
    { id: 'work', label: 'Trabajo' },
    { id: 'ideas', label: 'Ideas' },
    { id: 'other', label: 'Otros' }
];

export const noteColors = [
    '#8b7cf6',
    '#60a5fa',
    '#34d399',
    '#fbbf24',
    '#f472b6',
    '#fb923c',
    '#2dd4bf',
    '#94a3b8'
];

export default function NoteForm({
    initialData,
    onSave,
    onCancel
}) {
    const [title, setTitle] = useState(
        initialData?.title || ''
    );

    const [content, setContent] = useState(
        initialData?.content || ''
    );

    const [category, setCategory] = useState(
        initialData?.category || 'personal'
    );

    const [color, setColor] = useState(
        initialData?.color || noteColors[0]
    );

    const [type, setType] = useState(
        initialData?.type || 'text'
    );

    const [items, setItems] = useState(
        initialData?.items || []
    );

    const [newItem, setNewItem] = useState('');
    const [reminderEnabled, setReminderEnabled] = useState(
        initialData?.reminderEnabled || false
    );

    const [reminderDate, setReminderDate] = useState(
        initialData?.reminderDate || ''
    );

    const [reminderTime, setReminderTime] = useState(
        initialData?.reminderTime || '09:00'
    );
    const [confirming, setConfirming] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    function addItem() {
        if (!newItem.trim()) return;

        setItems(previous => [
            ...previous,
            {
                id: crypto.randomUUID(),
                text: newItem.trim(),
                completed: false
            }
        ]);

        setNewItem('');
    }

    function toggleItem(id) {
        setItems(previous =>
            previous.map(item =>
                item.id === id
                    ? { ...item, completed: !item.completed }
                    : item
            )
        );
    }

    function removeItem(id) {
        setItems(previous =>
            previous.filter(item => item.id !== id)
        );
    }

    function handleSubmit(event) {
        event.preventDefault();
        setError('');

        if (!title.trim()) {
            setError('Escribe un título para tu nota.');
            return;
        }

        if (type === 'text' && !content.trim()) {
            setError('Escribe el contenido de tu nota.');
            return;
        }

        if (type === 'checklist' && items.length === 0) {
            setError('Agrega al menos un elemento.');
            return;
        }

        if (type === 'checklist' && newItem.trim()) {
            setError('Agrega el elemento pendiente antes de guardar.');
            return;
        }

        if (reminderEnabled) {
            if (!reminderDate || !reminderTime) {
                setError('Selecciona la fecha y hora del recordatorio.');
                return;
            }

            const scheduledDate = new Date(
                `${reminderDate}T${reminderTime}:00`
            );

            const unchangedReminder =
                initialData?.reminderEnabled &&
                initialData?.reminderDate === reminderDate &&
                initialData?.reminderTime === reminderTime;

            if (
                Number.isNaN(scheduledDate.getTime()) ||
                (!unchangedReminder && scheduledDate.getTime() <= Date.now())
            ) {
                setError('El recordatorio debe programarse para una fecha y hora futura.');
                return;
            }
        }

        setConfirming(true);
    }

    async function confirmSave() {
        setSaving(true);
        setError('');

        try {
            await onSave({
                title: title.trim(),
                content: content.trim(),
                category,
                color,
                type,
                items,
                reminderEnabled,
                reminderDate: reminderEnabled ? reminderDate : '',
                reminderTime: reminderEnabled ? reminderTime : ''
            });

            setConfirming(false);
        } catch (error) {
            setError(error.message || 'No se pudo guardar la nota.');
            setConfirming(false);
        } finally {
            setSaving(false);
        }
    }

    return (
        <motion.div
            className="note-form"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ '--note-color': color }}
        >
            <div className="nf-heading">
                <div className="nf-heading-icon">
                    <StickyNote size={25} />
                </div>

                <div>
                    <h2>
                        {initialData ? 'Editar nota' : 'Nueva nota'}
                    </h2>
                    <p>Un espacio para tus pensamientos.</p>
                </div>

                <button
                    type="button"
                    className="nf-close"
                    onClick={onCancel}
                    aria-label="Cerrar formulario"
                >
                    <X size={22} />
                </button>
            </div>

            <form onSubmit={handleSubmit}>
                <label className="nf-label">Tipo de nota</label>

                <div className="nf-types">
                    <button
                        type="button"
                        className={type === 'text' ? 'active' : ''}
                        onClick={() => setType('text')}
                    >
                        <StickyNote size={20} />
                        Nota de texto
                    </button>

                    <button
                        type="button"
                        className={type === 'checklist' ? 'active' : ''}
                        onClick={() => setType('checklist')}
                    >
                        <ListChecks size={20} />
                        Lista de tareas
                    </button>
                </div>

                <label className="nf-label" htmlFor="note-title">
                    Título
                </label>

                <input
                    id="note-title"
                    value={title}
                    onChange={event => setTitle(event.target.value)}
                    placeholder="Escribe un título..."
                    maxLength={100}
                />

                <label className="nf-label">Categoría</label>

                <div className="nf-categories">
                    {noteCategories.map(item => (
                        <button
                            key={item.id}
                            type="button"
                            className={category === item.id ? 'active' : ''}
                            onClick={() => setCategory(item.id)}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                <label className="nf-label">Color de la nota</label>

                <div className="nf-colors">
                    {noteColors.map(item => (
                        <button
                            key={item}
                            type="button"
                            aria-label={`Seleccionar color ${item}`}
                            aria-pressed={color === item}
                            className={color === item ? 'selected' : ''}
                            style={{ background: item }}
                            onClick={() => setColor(item)}
                        >
                            {color === item && <CheckCircle2 size={18} />}
                        </button>
                    ))}
                </div>

                {type === 'text' ? (
                    <>
                        <label className="nf-label" htmlFor="note-content">
                            Contenido
                        </label>

                        <textarea
                            id="note-content"
                            value={content}
                            onChange={event => setContent(event.target.value)}
                            placeholder="Escribe lo que tienes en mente..."
                            rows={8}
                        />

                        <small className="nf-counter">
                            {content.length} caracteres
                        </small>
                    </>
                ) : (
                    <>
                        <label className="nf-label">Lista de tareas</label>

                        <div className="nf-checklist">
                            {items.map(item => (
                                <div
                                    key={item.id}
                                    className={`nf-task ${item.completed ? 'done' : ''}`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={item.completed}
                                        onChange={() => toggleItem(item.id)}
                                        aria-label={`Completar ${item.text}`}
                                    />

                                    <span>{item.text}</span>

                                    <button
                                        type="button"
                                        onClick={() => removeItem(item.id)}
                                        aria-label={`Quitar ${item.text}`}
                                    >
                                        <Trash2 size={17} />
                                    </button>
                                </div>
                            ))}
                        </div>

                        <div className="nf-add-task">
                            <input
                                value={newItem}
                                onChange={event => setNewItem(event.target.value)}
                                placeholder="Agregar una tarea..."
                                aria-label="Nueva tarea"
                                onKeyDown={event => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        addItem();
                                    }
                                }}
                            />

                            <button type="button" onClick={addItem}
                                aria-label="Agregar tarea">
                                <Plus size={22} />
                            </button>
                        </div>
                    </>
                )}

                <div className="nf-reminder">
                    <div className="nf-reminder-header">
                        <div className="nf-reminder-icon">
                            <Bell size={22} />
                        </div>

                        <div className="nf-reminder-info">
                            <h3>Recordatorio</h3>
                            <p>Recibe un aviso para revisar esta nota.</p>
                        </div>

                        <button
                            type="button"
                            role="switch"
                            aria-label="Activar recordatorio"
                            aria-checked={reminderEnabled}
                            className={`nf-switch ${reminderEnabled ? 'active' : ''}`}
                            onClick={() => setReminderEnabled(previous => !previous)}
                        >
                            <span />
                        </button>
                    </div>

                    {reminderEnabled && (
                        <motion.div
                            className="nf-reminder-fields"
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                        >
                            <div className="nf-reminder-field">
                                <label htmlFor="note-reminder-date">
                                    <CalendarDays size={16} />
                                    Fecha del aviso
                                </label>

                                <input
                                    id="note-reminder-date"
                                    type="date"
                                    value={reminderDate}
                                    onChange={event => setReminderDate(event.target.value)}
                                />
                            </div>

                            <div className="nf-reminder-field">
                                <label htmlFor="note-reminder-time">
                                    <Clock size={16} />
                                    Hora del aviso
                                </label>

                                <input
                                    id="note-reminder-time"
                                    type="time"
                                    value={reminderTime}
                                    onChange={event => setReminderTime(event.target.value)}
                                />
                            </div>

                            <div className="nf-reminder-message">
                                <Bell size={15} />
                                Recibirás un aviso en Android, incluso si
                                The Time está cerrado.
                            </div>
                        </motion.div>
                    )}
                </div>

                {error && <p className="nf-error">{error}</p>}

                <button type="submit" className="nf-save">
                    <Save size={19} />
                    {initialData ? 'Guardar cambios' : 'Guardar nota'}
                </button>
            </form>

            {confirming && (
                <div className="nf-overlay">
                    <motion.div
                        className="nf-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Confirmar guardado"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                    >
                        <div className="nf-dialog-icon">
                            <Save size={28} />
                        </div>

                        <h3>
                            {initialData
                                ? '¿Guardar los cambios?'
                                : '¿Guardar esta nota?'}
                        </h3>

                        <p>
                            Confirma que deseas guardar la información de
                            «{title}».
                        </p>

                        <div className="nf-dialog-actions">
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => setConfirming(false)}
                            >
                                Cancelar
                            </button>

                            <button
                                type="button"
                                disabled={saving}
                                onClick={confirmSave}
                            >
                                {saving ? 'Guardando...' : 'Confirmar'}
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}
        </motion.div>
    );
}
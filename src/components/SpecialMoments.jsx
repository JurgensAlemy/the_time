import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'motion/react';
import {
    ArrowLeft, Plus, Camera, Heart,
    CalendarDays, Pencil, Trash2, X, CheckCircle2
} from 'lucide-react';

import MomentForm from './MomentForm';

import {
    getMoments,
    createMoment,
    updateMoment,
    deleteMoment
} from '../services/momentService';

import '../styles/special-moments.css';

function MomentPhoto({ photo, title, onClick }) {
    const [url, setUrl] = useState('');

    useEffect(() => {
        if (!photo) {
            setUrl('');
            return;
        }

        const objectUrl = URL.createObjectURL(photo);
        setUrl(objectUrl);

        return () => URL.revokeObjectURL(objectUrl);
    }, [photo]);

    if (!photo || !url) return null;

    return (
        <img
            src={url}
            alt={title}
            className="moment-image"
            loading="lazy"
            onClick={onClick}
        />
    );
}

export default function SpecialMoments({
    onBack,
    searchTarget,
    onSearchHandled
}) {
    const moments = useLiveQuery(
        () => getMoments(),
        [],
        []
    );

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [viewing, setViewing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const [toast, setToast] = useState('');

    useEffect(() => {
        if (searchTarget?.type !== 'moment') return;

        const moment = moments.find(
            item => String(item.id) === String(searchTarget.id)
        );

        if (!moment) return;

        setShowForm(false);
        setEditing(null);
        setViewing(moment);

        onSearchHandled?.();

    }, [searchTarget, moments, onSearchHandled]);

    useEffect(() => {
        if (!toast) return;

        const timer = setTimeout(() => {
            setToast('');
        }, 3500);

        return () => clearTimeout(timer);
    }, [toast]);

    function openCreate() {
        setEditing(null);
        setShowForm(true);
    }

    function openEdit(moment) {
        setEditing(moment);
        setShowForm(true);
    }

    function closeForm() {
        setShowForm(false);
        setEditing(null);
    }

    async function handleSave(data) {
        if (editing) {
            await updateMoment(editing.id, data);
            setToast('Recuerdo actualizado correctamente');
        } else {
            await createMoment(data);
            setToast('Recuerdo guardado correctamente');
        }

        closeForm();
    }

    async function handleDelete() {
        if (!deleting || busy) return;

        setBusy(true);
        setError('');

        try {
            await deleteMoment(deleting.id);
            setDeleting(null);
            setToast('Recuerdo eliminado correctamente');
        } catch {
            setError('No se pudo eliminar el recuerdo.');
        } finally {
            setBusy(false);
        }
    }

    function formatDate(date) {
        return new Date(
            `${date}T12:00:00`
        ).toLocaleDateString('es-PE', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
    }

    return (
        <div className="moments-page">
            {showForm ? (
                <MomentForm
                    key={editing?.id || 'new'}
                    initialData={editing}
                    onSave={handleSave}
                    onCancel={closeForm}
                />
            ) : (
                <>
                    <div className="moments-heading">
                        <button
                            className="moment-close"
                            onClick={onBack}
                            aria-label="Volver"
                        >
                            <ArrowLeft size={21} />
                        </button>

                        <div>
                            <h2>Nuestros momentos</h2>
                            <p>Recuerdos que merecen quedarse.</p>
                        </div>
                    </div>

                    <motion.section
                        className="moments-banner"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        <Camera size={34} />

                        <h3>Nuestra historia en imágenes</h3>

                        <p>
                            El tiempo pasa, pero los recuerdos
                            permanecen.
                        </p>

                        <div className="moments-count">
                            <Heart size={15} />
                            {moments.length}{' '}
                            {moments.length === 1
                                ? 'recuerdo guardado'
                                : 'recuerdos guardados'}
                        </div>
                    </motion.section>

                    <motion.button
                        className="moment-save"
                        whileTap={{ scale: 0.97 }}
                        onClick={openCreate}
                    >
                        <Plus size={21} />
                        Agregar recuerdo
                    </motion.button>

                    {moments.length === 0 ? (
                        <div className="moments-empty">
                            <Camera size={40} />

                            <h3>Una historia por escribir</h3>

                            <p>
                                Guarda aquí esos pequeños momentos
                                que hacen especial su historia.
                            </p>
                        </div>
                    ) : (
                        <div className="moments-list">
                            {moments.map(moment => (
                                <motion.article
                                    key={moment.id}
                                    className="moment-card"
                                    layout
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                >
                                    {moment.photo && (
                                        <MomentPhoto
                                            photo={moment.photo}
                                            title={moment.title}
                                            onClick={() => setViewing(moment)}
                                        />
                                    )}

                                    <div className="moment-card-body">
                                        <span className="moment-card-date">
                                            <CalendarDays size={14} />
                                            {formatDate(moment.date)}
                                        </span>

                                        <h3>{moment.title}</h3>

                                        {moment.description && (
                                            <p>{moment.description}</p>
                                        )}

                                        <div className="moment-card-actions">
                                            <button
                                                onClick={() => openEdit(moment)}
                                            >
                                                <Pencil size={16} />
                                                Editar
                                            </button>

                                            <button
                                                className="moment-delete"
                                                onClick={() => {
                                                    setError('');
                                                    setDeleting(moment);
                                                }}
                                            >
                                                <Trash2 size={16} />
                                                Eliminar
                                            </button>
                                        </div>
                                    </div>
                                </motion.article>
                            ))}
                        </div>
                    )}
                </>
            )}

            <AnimatePresence>
                {viewing && (
                    <motion.div
                        className="moment-viewer"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setViewing(null)}
                    >
                        <button
                            className="moment-viewer-close"
                            aria-label="Cerrar fotografía"
                            onClick={() => setViewing(null)}
                        >
                            <X size={26} />
                        </button>

                        <div
                            className="moment-viewer-content"
                            onClick={e => e.stopPropagation()}
                        >
                            <MomentPhoto
                                photo={viewing.photo}
                                title={viewing.title}
                            />

                            <h3>{viewing.title}</h3>
                            <p>{formatDate(viewing.date)}</p>

                            {viewing.description && (
                                <p>{viewing.description}</p>
                            )}
                        </div>
                    </motion.div>
                )}

                {deleting && (
                    <motion.div
                        className="moment-dialog-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <motion.div
                            className="moment-dialog"
                            role="dialog"
                            aria-modal="true"
                            aria-label="Eliminar recuerdo"
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                        >
                            <Trash2 size={32} />

                            <h3>¿Eliminar recuerdo?</h3>

                            <p>
                                Se eliminará "{deleting.title}"
                                permanentemente.
                            </p>

                            {error && (
                                <p className="moment-error">{error}</p>
                            )}

                            <div className="moment-dialog-actions">
                                <button
                                    disabled={busy}
                                    onClick={() => setDeleting(null)}
                                >
                                    Cancelar
                                </button>

                                <button
                                    className="moment-confirm-delete"
                                    disabled={busy}
                                    onClick={handleDelete}
                                >
                                    {busy ? 'Eliminando...' : 'Eliminar'}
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
                        className="success-toast"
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
import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'motion/react';
import {
    ArrowLeft, Plus, Gift, Heart, CalendarDays,
    Pencil, Trash2, CheckCircle2, Circle,
    RotateCcw, Sparkles, X
} from 'lucide-react';

import WishForm, { wishCategories } from './WishForm';

import {
    getWishes,
    createWish,
    updateWish,
    completeWish,
    reopenWish,
    deleteWish
} from '../services/wishService';

import '../styles/special-wishes.css';
import { playCelebrationSound } from '../services/soundService';

const filters = [
    { id: 'all', label: 'Todos' },
    { id: 'pending', label: 'Pendientes' },
    { id: 'completed', label: 'Cumplidos' }
];

export default function SpecialWishes({
    onBack,
    searchTarget,
    onSearchHandled
}) {
    const wishes = useLiveQuery(
        () => getWishes(),
        [],
        []
    );

    const [filter, setFilter] = useState('all');
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [celebration, setCelebration] = useState(null);
    const [toast, setToast] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (searchTarget?.type !== 'wish') return;

        const wish = wishes.find(
            item => String(item.id) === String(searchTarget.id)
        );

        if (!wish) return;

        setFilter('all');
        setEditing(wish);
        setError('');
        setShowForm(true);

        onSearchHandled?.();

    }, [searchTarget, wishes, onSearchHandled]);

    const total = wishes.length;

    const completed = wishes.filter(
        wish => wish.status === 'completed'
    ).length;

    const pending = total - completed;

    const progress = total
        ? Math.round((completed / total) * 100)
        : 0;

    const filteredWishes = wishes.filter(
        wish => filter === 'all' || wish.status === filter
    );

    useEffect(() => {
        if (!toast) return;

        const timer = setTimeout(
            () => setToast(''),
            3500
        );

        return () => clearTimeout(timer);
    }, [toast]);

    useEffect(() => {
        if (!celebration) return;

        const timer = setTimeout(
            () => setCelebration(null),
            4500
        );

        return () => clearTimeout(timer);
    }, [celebration]);

    function openCreate() {
        setEditing(null);
        setError('');
        setShowForm(true);
    }

    function openEdit(wish) {
        setEditing(wish);
        setError('');
        setShowForm(true);
    }

    function closeForm() {
        setEditing(null);
        setShowForm(false);
    }

    async function handleSave(data) {
        if (editing) {
            await updateWish(editing.id, data);
            setToast('Deseo actualizado correctamente');
        } else {
            await createWish(data);
            setToast('Deseo guardado correctamente');
            setFilter('all');
        }

        closeForm();
    }

    async function handleToggle(wish) {
        if (busy) return;

        setBusy(true);
        setError('');

        try {
            if (wish.status === 'completed') {
                await reopenWish(wish.id);
                setToast('Deseo marcado como pendiente');
            } else {
                void playCelebrationSound();
                await completeWish(wish.id);
                setCelebration(wish);
            }
        } catch {
            setError('No se pudo actualizar el deseo.');
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete() {
        if (!deleting || busy) return;

        setBusy(true);
        setError('');

        try {
            await deleteWish(deleting.id);
            setDeleting(null);
            setToast('Deseo eliminado correctamente');
        } catch {
            setError('No se pudo eliminar el deseo.');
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
        <div className="wishes-page">
            {showForm ? (
                <WishForm
                    key={editing?.id || 'new'}
                    initialData={editing}
                    onSave={handleSave}
                    onCancel={closeForm}
                />
            ) : (
                <>
                    <div className="wishes-heading">
                        <button
                            className="wish-close"
                            onClick={onBack}
                            aria-label="Volver"
                        >
                            <ArrowLeft size={21} />
                        </button>

                        <div>
                            <h2>Nuestros deseos</h2>
                            <p>Sueños y planes por cumplir.</p>
                        </div>
                    </div>

                    <motion.section
                        className="wishes-banner"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        <div className="wishes-banner-icon">
                            <Gift size={35} />
                        </div>

                        <h3>Soñemos juntos</h3>

                        <p>
                            Todo gran recuerdo comienza
                            con un pequeño deseo.
                        </p>

                        <div className="wishes-stats">
                            {[
                                [total, 'Deseos'],
                                [completed, 'Cumplidos'],
                                [pending, 'Pendientes']
                            ].map(([value, label]) => (
                                <div key={label}>
                                    <strong>
                                        {String(value).padStart(2, '0')}
                                    </strong>
                                    <span>{label}</span>
                                </div>
                            ))}
                        </div>

                        <div className="wishes-progress-label">
                            <span>Nuestro progreso</span>
                            <strong>{progress}%</strong>
                        </div>

                        <div
                            className="wishes-progress"
                            role="progressbar"
                            aria-label="Deseos cumplidos"
                            aria-valuenow={progress}
                            aria-valuemin={0}
                            aria-valuemax={100}
                        >
                            <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${progress}%` }}
                                transition={{ duration: 0.6 }}
                            />
                        </div>
                    </motion.section>

                    <motion.button
                        className="wish-save"
                        whileTap={{ scale: 0.97 }}
                        onClick={openCreate}
                    >
                        <Plus size={21} />
                        Agregar deseo
                    </motion.button>

                    <div className="wishes-filters">
                        {filters.map(({ id, label }) => (
                            <button
                                key={id}
                                className={
                                    filter === id ? 'active' : ''
                                }
                                onClick={() => setFilter(id)}
                                aria-pressed={filter === id}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    {error && !deleting && (
                        <p className="wish-error" role="alert">
                            {error}
                        </p>
                    )}

                    {filteredWishes.length === 0 ? (
                        <div className="wishes-empty">
                            <Gift size={38} />

                            <h3>
                                {filter === 'completed'
                                    ? 'Sueños por hacerse realidad'
                                    : filter === 'pending'
                                        ? 'No hay deseos pendientes'
                                        : 'Una lista por comenzar'}
                            </h3>

                            <p>
                                {filter === 'all'
                                    ? 'Agrega esos sueños que quieren cumplir juntos.'
                                    : 'Aquí aparecerán los deseos de esta categoría.'}
                            </p>
                        </div>
                    ) : (
                        <div className="wishes-list">
                            <AnimatePresence>
                                {filteredWishes.map(wish => {
                                    const category =
                                        wishCategories.find(
                                            item => item.id === wish.category
                                        ) || wishCategories[4];

                                    const Icon = category.icon;

                                    const done =
                                        wish.status === 'completed';

                                    return (
                                        <motion.article
                                            key={wish.id}
                                            layout
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, scale: 0.95 }}
                                            className={`wish-card ${done ? 'completed' : ''
                                                }`}
                                        >
                                            <div className="wish-card-main">
                                                <div className="wish-card-icon">
                                                    <Icon size={25} />
                                                </div>

                                                <div className="wish-card-content">
                                                    <span className="wish-card-category">
                                                        {category.label}
                                                    </span>

                                                    <h3>{wish.title}</h3>

                                                    {wish.description && (
                                                        <p>{wish.description}</p>
                                                    )}

                                                    {wish.targetDate && (
                                                        <span className="wish-card-date">
                                                            <CalendarDays size={14} />
                                                            {formatDate(wish.targetDate)}
                                                        </span>
                                                    )}
                                                </div>

                                                <motion.button
                                                    className="wish-toggle"
                                                    whileTap={{ scale: 0.85 }}
                                                    onClick={() => handleToggle(wish)}
                                                    disabled={busy}
                                                    aria-label={
                                                        done
                                                            ? 'Marcar como pendiente'
                                                            : 'Marcar como cumplido'
                                                    }
                                                >
                                                    {done
                                                        ? <CheckCircle2 size={28} />
                                                        : <Circle size={28} />}
                                                </motion.button>
                                            </div>

                                            {done && (
                                                <div className="wish-completed-label">
                                                    <Sparkles size={14} />
                                                    Sueño cumplido
                                                </div>
                                            )}

                                            <div className="wish-card-actions">
                                                {done && (
                                                    <button
                                                        disabled={busy}
                                                        onClick={() => handleToggle(wish)}
                                                    >
                                                        <RotateCcw size={15} />
                                                        Reabrir
                                                    </button>
                                                )}

                                                <button
                                                    disabled={busy}
                                                    onClick={() => openEdit(wish)}
                                                >
                                                    <Pencil size={15} />
                                                    Editar
                                                </button>

                                                <button
                                                    className="wish-delete"
                                                    disabled={busy}
                                                    onClick={() => {
                                                        setError('');
                                                        setDeleting(wish);
                                                    }}
                                                >
                                                    <Trash2 size={15} />
                                                    Eliminar
                                                </button>
                                            </div>
                                        </motion.article>
                                    );
                                })}
                            </AnimatePresence>
                        </div>
                    )}

                    <div className="wishes-footer">
                        <Heart size={14} />
                        Un sueño más cerca de hacerse realidad.
                    </div>
                </>
            )}

            {/* Celebración de deseo cumplido */}

            <AnimatePresence>
                {celebration && (
                    <motion.div
                        className="wish-celebration-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setCelebration(null)}
                    >
                        <motion.div
                            className="wish-celebration"
                            initial={{ scale: 0.6, y: 40, opacity: 0 }}
                            animate={{ scale: 1, y: 0, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            transition={{
                                type: 'spring',
                                stiffness: 180,
                                damping: 15
                            }}
                            role="dialog"
                            aria-modal="true"
                            aria-label="Deseo cumplido"
                            onClick={e => e.stopPropagation()}
                        >
                            <button
                                className="wish-celebration-close"
                                onClick={() => setCelebration(null)}
                                aria-label="Cerrar celebración"
                            >
                                <X size={20} />
                            </button>

                            <div className="wish-celebration-stage">

                                {/* Resplandor de fondo */}
                                <motion.div
                                    className="wish-celebration-glow"
                                    animate={{
                                        scale: [0.7, 1.3, 1],
                                        opacity: [0, 0.8, 0.4]
                                    }}
                                    transition={{ duration: 2 }}
                                />

                                {/* Ondas expansivas */}
                                {[0, 1, 2].map(i => (
                                    <motion.div
                                        key={i}
                                        className="wish-celebration-ring"
                                        initial={{ scale: 0.5, opacity: 0 }}
                                        animate={{
                                            scale: [0.5, 2.2],
                                            opacity: [0, 0.7, 0]
                                        }}
                                        transition={{
                                            duration: 1.8,
                                            delay: 0.3 + i * 0.3
                                        }}
                                    />
                                ))}

                                {/* Partículas */}
                                <div className="wish-confetti">
                                    {Array.from({ length: 28 }, (_, i) => {
                                        const angle = i * Math.PI * 2 / 28;
                                        const distance = 65 + (i % 5) * 15;
                                        const size = 10 + (i % 4) * 5;

                                        return (
                                            <motion.span
                                                key={i}
                                                initial={{
                                                    x: 0,
                                                    y: 0,
                                                    scale: 0,
                                                    opacity: 0
                                                }}
                                                animate={{
                                                    x: Math.cos(angle) * distance,
                                                    y: Math.sin(angle) * distance,
                                                    scale: [0, 1.3, 0.6],
                                                    rotate: [0, i * 25],
                                                    opacity: [0, 1, 1, 0]
                                                }}
                                                transition={{
                                                    duration: 2.4,
                                                    delay: 0.35 + (i % 5) * 0.08
                                                }}
                                            >
                                                {i % 3 === 0 ? (
                                                    <Heart
                                                        size={size}
                                                        fill="currentColor"
                                                    />
                                                ) : (
                                                    <Sparkles size={size} />
                                                )}
                                            </motion.span>
                                        );
                                    })}
                                </div>

                                {/* Corazón principal */}
                                <motion.div
                                    className="wish-celebration-heart"
                                    initial={{ scale: 0, rotate: -20 }}
                                    animate={{
                                        scale: [0, 1.3, 0.95, 1.15, 1],
                                        rotate: [-20, 10, -5, 0, 0]
                                    }}
                                    transition={{
                                        duration: 1.2,
                                        delay: 0.15
                                    }}
                                >
                                    <motion.div
                                        animate={{
                                            scale: [1, 1.15, 1, 1.08, 1]
                                        }}
                                        transition={{
                                            duration: 1.5,
                                            repeat: Infinity,
                                            repeatDelay: 0.5
                                        }}
                                    >
                                        <Heart size={55} fill="currentColor" />
                                    </motion.div>
                                </motion.div>
                            </div>

                            <motion.h2
                                initial={{ opacity: 0, y: 15 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.65 }}
                            >
                                ¡Lo conseguimos!
                            </motion.h2>

                            <motion.p
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.95 }}
                            >
                                {celebration.title}
                            </motion.p>

                            <motion.span
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ delay: 1.3, duration: 0.8 }}
                            >
                                Un sueño cumplido, un recuerdo para siempre.
                            </motion.span>

                            <motion.div
                                className="wish-celebration-decoration"
                                initial={{ opacity: 0, scale: 0 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: 1.6 }}
                            >
                                <Heart size={10} fill="currentColor" />
                                <Heart size={16} fill="currentColor" />
                                <Heart size={10} fill="currentColor" />
                            </motion.div>

                            <motion.div
                                className="wish-celebration-timer"
                                initial={{ width: '100%' }}
                                animate={{ width: '0%' }}
                                transition={{
                                    duration: 4.5,
                                    ease: 'linear'
                                }}
                            />
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Confirmación de eliminación */}

            <AnimatePresence>
                {deleting && (
                    <motion.div
                        className="wish-dialog-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <motion.div
                            className="wish-dialog"
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                            role="dialog"
                            aria-modal="true"
                            aria-label="Eliminar deseo"
                        >
                            <Trash2 size={32} />

                            <h3>¿Eliminar deseo?</h3>

                            <p>
                                Se eliminará "{deleting.title}"
                                permanentemente.
                            </p>

                            {error && (
                                <p className="wish-error">{error}</p>
                            )}

                            <div className="wish-dialog-actions">
                                <button
                                    disabled={busy}
                                    onClick={() => setDeleting(null)}
                                >
                                    Cancelar
                                </button>

                                <button
                                    className="wish-confirm-delete"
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

            {/* Mensajes de confirmación */}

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
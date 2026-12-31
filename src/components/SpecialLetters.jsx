import { uiT, uiFmt, uiLocale } from "../services/i18n";
import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    motion,
    AnimatePresence,
    useReducedMotion
} from 'motion/react';

import {
    ArrowLeft, Plus, Mail, MailOpen, Heart,
    Lock, CalendarDays, Pencil, Trash2,
    X, CheckCircle2, Sparkles, Bell
} from 'lucide-react';

import LetterForm from './LetterForm';

import {
    getLetters,
    createLetter,
    updateLetter,
    deleteLetter,
    openLetter,
    canOpenLetter
} from '../services/letterService';

import {
    LetterEnvelope
} from './LetterPresentation';

import LetterReader from './LetterFlightReader';

import '../styles/special-letters.css';

function formatDate(date) {
    if (!date) return '';

    return new Date(`${date}T12:00:00`)
        .toLocaleDateString(uiLocale(), {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
}

export default function SpecialLetters({
    profile,
    onBack,
    searchTarget,
    onSearchHandled
}) {
    const letters = useLiveQuery(getLetters, [], []);

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [reading, setReading] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [filter, setFilter] = useState('all');
    const [toast, setToast] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [, setClock] = useState(0);

    useEffect(() => {
        if (searchTarget?.type !== 'letter') return;

        const letter = letters.find(
            item => String(item.id) === String(searchTarget.id)
        );

        if (!letter) return;

        setShowForm(false);
        setEditing(null);
        setError('');

        if (letter.status === 'opened') {
            setFilter('opened');
            setReading(letter);

        } else if (!canOpenLetter(letter)) {
            setFilter('locked');

            setError(
                uiFmt("Podrás abrir esta carta el {{0}}.",(formatDate(letter.openDate)))
            );

        } else {
            setFilter('sealed');
        }

        onSearchHandled?.();

    }, [searchTarget, letters, onSearchHandled]);

    useEffect(() => {
        const timer = setInterval(
            () => setClock(value => value + 1),
            30000
        );

        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        if (!toast) return;

        const timer = setTimeout(
            () => setToast(''),
            3500
        );

        return () => clearTimeout(timer);
    }, [toast]);

    const openedCount = letters.filter(
        letter => letter.status === 'opened'
    ).length;

    const lockedCount = letters.filter(
        letter =>
            letter.status !== 'opened' &&
            !canOpenLetter(letter)
    ).length;

    const availableCount = letters.filter(
        letter =>
            letter.status !== 'opened' &&
            canOpenLetter(letter)
    ).length;

    const filteredLetters = letters.filter(letter => {
        if (filter === 'opened') {
            return letter.status === 'opened';
        }

        if (filter === 'locked') {
            return (
                letter.status !== 'opened' &&
                !canOpenLetter(letter)
            );
        }

        if (filter === 'sealed') {
            return (
                letter.status !== 'opened' &&
                canOpenLetter(letter)
            );
        }

        return true;
    });

    function closeForm() {
        setShowForm(false);
        setEditing(null);
    }

    function openCreate() {
        setEditing(null);
        setError('');
        setShowForm(true);
    }

    function openEdit(letter) {
        setEditing(letter);
        setError('');
        setShowForm(true);
    }

    async function handleSave(data) {
        if (editing) {
            await updateLetter(editing.id, data);
            setToast(uiT('Carta actualizada correctamente'));
        } else {
            await createLetter(data);
            setToast(uiT('Tu carta ha sido sellada'));
        }

        setFilter('all');
        closeForm();
    }

    async function handleOpen(letter) {
        if (busy) return;

        if (
            letter.status !== 'opened' &&
            !canOpenLetter(letter)
        ) {
            setError(
                uiFmt("Podrás abrir esta carta el {{0}}.",(formatDate(letter.openDate)))
            );

            return;
        }

        setBusy(true);
        setError('');

        try {
            const opened = await openLetter(letter.id);
            setReading(opened);
        } catch (error) {
            setError(error.message);
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete() {
        if (!deleting || busy) return;

        setBusy(true);

        try {
            await deleteLetter(deleting.id);
            setDeleting(null);
            setToast(uiT('Carta eliminada correctamente'));
        } catch (error) {
            setError(uiT('No se pudo eliminar la carta.'));
            setDeleting(null);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="letters-page">
            {showForm ? (
                <LetterForm
                    key={editing?.id || 'new'}
                    profile={profile}
                    initialData={editing}
                    onSave={handleSave}
                    onCancel={closeForm}
                />
            ) : (
                <>
                    <div className="sl-heading">
                        <button
                            className="lf-close"
                            onClick={onBack}
                            aria-label={uiT("Volver")}
                        >
                            <ArrowLeft size={21} />
                        </button>

                        <div>
                            <h2>{uiT("Nuestras cartas")}</h2>
                            <p>{uiT("Palabras que guardan sentimientos.")}</p>
                        </div>
                    </div>

                    <motion.div
                        className="sl-banner"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        <div className="sl-banner-icon">
                            <Mail size={35} />
                            <Heart size={15} fill="currentColor" />
                        </div>

                        <span>{uiT("NUESTRO BUZÓN DE AMOR")}</span>

                        <h2>{uiT("Cartas para el corazón")}</h2>

                        <p>{uiT("Hay sentimientos que merecen convertirse en palabras.")}</p>
                    </motion.div>

                    <div className="sl-stats">
                        {[
                            {
                                icon: Mail,
                                value: availableCount,
                                label: uiT('Por abrir')
                            },
                            {
                                icon: Lock,
                                value: lockedCount,
                                label: uiT('Futuras')
                            },
                            {
                                icon: MailOpen,
                                value: openedCount,
                                label: uiT('Abiertas')
                            }
                        ].map(({ icon: Icon, value, label }) => (
                            <div
                                className="sl-stat"
                                key={label}
                            >
                                <Icon size={21} />
                                <strong>{value}</strong>
                                <span>{label}</span>
                            </div>
                        ))}
                    </div>

                    <button
                        className="lf-save"
                        onClick={openCreate}
                    >
                        <Plus size={20} />{uiT("Escribir una carta")}</button>

                    <div className="sl-filters">
                        {[
                            ['all', 'Todas'],
                            ['sealed', 'Por abrir'],
                            ['locked', 'Futuras'],
                            ['opened', 'Abiertas']
                        ].map(([id, label]) => (
                            <button
                                key={id}
                                className={
                                    filter === id ? 'active' : ''
                                }
                                onClick={() => setFilter(id)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    {error && (
                        <p className="lf-error" role="alert">
                            {error}
                        </p>
                    )}

                    {filteredLetters.length === 0 ? (
                        <div className="sl-empty">
                            <Mail size={42} />

                            <h3>
                                {filter === 'all'
                                    ? uiT('Nuestro buzón está vacío')
                                    : uiT('No hay cartas aquí')}
                            </h3>

                            <p>{uiT("Cada carta puede guardar una parte de nuestra historia.")}</p>
                        </div>
                    ) : (
                        <div className="sl-list">
                            <AnimatePresence>
                                {filteredLetters.map(letter => {
                                    const opened =
                                        letter.status === 'opened';

                                    const locked =
                                        !opened &&
                                        !canOpenLetter(letter);

                                    return (
                                        <motion.article
                                            key={letter.id}
                                            className="sl-card"
                                            layout
                                            initial={{
                                                opacity: 0,
                                                y: 10
                                            }}
                                            animate={{
                                                opacity: 1,
                                                y: 0
                                            }}
                                            exit={{
                                                opacity: 0,
                                                scale: 0.95
                                            }}
                                        >
                                            <button
                                                className="sl-card-envelope"
                                                onClick={() =>
                                                    handleOpen(letter)
                                                }
                                                disabled={busy}
                                                aria-label={
                                                    uiFmt("Abrir {{0}}",(letter.title))
                                                }
                                            >
                                                <LetterEnvelope
                                                    letter={letter}
                                                    opened={opened}
                                                />
                                            </button>

                                            <div className="sl-card-info">
                                                <span className="sl-status">
                                                    {locked
                                                        ? <Lock size={13} />
                                                        : opened
                                                            ? <MailOpen size={13} />
                                                            : <Heart size={13} />}

                                                    {locked
                                                        ? uiT('Para el futuro')
                                                        : opened
                                                            ? uiT('Abierta')
                                                            : uiT('Sin abrir')}
                                                </span>

                                                <h3>{letter.title}</h3>

                                                <p>{uiT("De ")}{letter.sender}
                                                    {uiT(' para ')}
                                                    {letter.recipient}
                                                </p>

                                                {letter.openDate && (
                                                    <span className="sl-date">
                                                        <CalendarDays size={14} />
                                                        {formatDate(letter.openDate)}
                                                    </span>
                                                )}

                                                {letter.reminderEnabled &&
                                                    !opened && (
                                                        <span className="sl-date">
                                                            <Bell size={13} />{uiT("Aviso configurado")}</span>
                                                    )
                                                }
                                            </div>

                                            <div className="sl-card-actions">
                                                <button
                                                    className="sl-open-button"
                                                    onClick={() =>
                                                        handleOpen(letter)
                                                    }
                                                    disabled={locked || busy}
                                                >
                                                    {locked
                                                        ? <Lock size={16} />
                                                        : <MailOpen size={16} />}

                                                    {locked
                                                        ? uiT('Sellada')
                                                        : opened
                                                            ? uiT('Leer')
                                                            : uiT('Abrir')}
                                                </button>

                                                {!locked && (
                                                    <button
                                                        onClick={() =>
                                                            openEdit(letter)
                                                        }
                                                        aria-label={uiT("Editar carta")}
                                                        disabled={busy}
                                                    >
                                                        <Pencil size={17} />
                                                    </button>
                                                )}

                                                <button
                                                    className="sl-delete-button"
                                                    onClick={() =>
                                                        setDeleting(letter)
                                                    }
                                                    aria-label={uiT("Eliminar carta")}
                                                    disabled={busy}
                                                >
                                                    <Trash2 size={17} />
                                                </button>
                                            </div>
                                        </motion.article>
                                    );
                                })}
                            </AnimatePresence>
                        </div>
                    )}

                    <div className="sl-footer">
                        <Heart size={15} />{uiT("El amor también se escribe.")}</div>
                </>
            )}

            <AnimatePresence>
                {reading && (
                    <LetterReader
                        letter={reading}
                        onClose={() => setReading(null)}
                    />
                )}

                {deleting && (
                    <motion.div
                        className="sl-dialog-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <motion.div
                            className="sl-dialog"
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                            role="dialog"
                            aria-modal="true"
                            aria-label={uiT("Eliminar carta")}
                        >
                            <Trash2 size={30} />

                            <h3>{uiT("¿Eliminar esta carta?")}</h3>

                            <p>{uiT("La carta \"")}{deleting.title}{uiT("\" se eliminará permanentemente.")}</p>

                            <div>
                                <button
                                    onClick={() => setDeleting(null)}
                                    disabled={busy}
                                >{uiT("Cancelar")}</button>

                                <button
                                    className="danger"
                                    onClick={handleDelete}
                                    disabled={busy}
                                >{uiT("Eliminar")}</button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}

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
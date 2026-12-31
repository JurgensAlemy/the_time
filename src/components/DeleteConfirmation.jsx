import { uiT, uiLocale } from "../services/i18n";
import { motion } from 'motion/react';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';

export default function DeleteConfirmation({
    event,
    onConfirm,
    onCancel
}) {
    const [scope, setScope] = useState('single');
    const [deleting, setDeleting] = useState(false);

    async function handleConfirm() {
        if (deleting) return;

        setDeleting(true);

        try {
            await onConfirm(scope);
        } finally {
            setDeleting(false);
        }
    }

    if (!event) return null;

    return (
        <div
            className="delete-modal-overlay"
            onClick={() => {
                if (!deleting) onCancel();
            }}
        >
            <motion.section
                className="delete-modal"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.2 }}
                onClick={e => e.stopPropagation()}
                role="alertdialog"
                aria-modal="true"
                aria-label={uiT("Eliminar actividad")}
            >
                <div className="delete-modal-icon">
                    <Trash2 size={28} />
                </div>

                <h2>{uiT("¿Eliminar actividad?")}</h2>

                <p>{uiT("Esta actividad y sus recordatorios serán eliminados permanentemente.")}</p>

                <div className="delete-event-preview">
                    <span>{uiT("ACTIVIDAD SELECCIONADA")}</span>
                    <strong>{event.title}</strong>
                    <small>
                        {new Date(
                            `${event.date}T12:00:00`
                        ).toLocaleDateString(uiLocale(), {
                            day: 'numeric',
                            month: 'long'
                        })}
                        {' · '}
                        {event.time || uiT('Todo el día')}
                        {event.endTime && ` - ${event.endTime}`}
                    </small>
                </div>

                {event.seriesId && (
                    <div className="recurrence-delete-options">
                        {[
                            {
                                value: 'single',
                                title: uiT('Solo esta actividad'),
                                description: uiT('Conservar las demás repeticiones.')
                            },
                            {
                                value: 'future',
                                title: uiT('Esta y las siguientes'),
                                description: uiT('Conservar las actividades anteriores.')
                            },
                            {
                                value: 'all',
                                title: uiT('Toda la serie'),
                                description: uiT('Eliminar todas las repeticiones.')
                            }
                        ].map(option => (
                            <button
                                key={option.value}
                                type="button"
                                disabled={deleting}
                                aria-pressed={scope === option.value}
                                className={`recurrence-delete-option ${scope === option.value ? 'selected' : ''
                                    }`}
                                onClick={() => setScope(option.value)}
                            >
                                <span className="recurrence-radio" />

                                <div>
                                    <strong>{option.title}</strong>
                                    <small>{option.description}</small>
                                </div>
                            </button>
                        ))}
                    </div>
                )}

                <div className="delete-modal-actions">
                    <button
                        className="delete-cancel-button"
                        onClick={onCancel}
                        disabled={deleting}
                    >{uiT("Cancelar")}</button>

                    <button
                        className="delete-confirm-button"
                        onClick={handleConfirm}
                        disabled={deleting}
                    >
                        <Trash2 size={17} />{uiT("Eliminar")}</button>
                </div>
            </motion.section>
        </div>
    );
}
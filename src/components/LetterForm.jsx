import { useState } from 'react';
import { motion } from 'motion/react';
import {
    X, Heart, Mail, Lock, CalendarDays,
    PenLine, Check, LoaderCircle
} from 'lucide-react';

import {
    letterTemplates,
    getLetterTemplate
} from '../services/letterTemplates';

import '../styles/special-letters.css';

export default function LetterForm({
    profile,
    initialData,
    onSave,
    onCancel,
    saveLabel = null
}) {
    const [title, setTitle] = useState(
        initialData?.title || ''
    );

    const [recipient, setRecipient] = useState(
        initialData?.recipient ||
        profile?.specialPersonName || ''
    );

    const [sender, setSender] = useState(
        initialData?.sender || profile?.name || ''
    );

    const [content, setContent] = useState(
        initialData?.content || ''
    );

    const [templateId, setTemplateId] = useState(
        initialData?.templateId || 'romantic'
    );

    const [scheduled, setScheduled] = useState(
        Boolean(initialData?.openDate)
    );

    const [openDate, setOpenDate] = useState(
        initialData?.openDate || ''
    );

    const [reminderEnabled, setReminderEnabled] = useState(
        initialData?.reminderEnabled ?? true
    );

    const [reminderTime, setReminderTime] = useState(
        initialData?.reminderTime || '09:00'
    );

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const template = getLetterTemplate(templateId);

    const now = new Date();

    const today = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0')
    ].join('-');

    async function handleSubmit(event) {
        event.preventDefault();
        setError('');

        if (!title.trim() || !content.trim()) {
            setError('Escribe un título y el contenido de tu carta.');
            return;
        }

        if (!recipient.trim() || !sender.trim()) {
            setError('Completa los nombres del remitente y destinatario.');
            return;
        }

        if (scheduled && (!openDate || openDate < today)) {
            setError('Selecciona una fecha de apertura válida.');
            return;
        }

        if (scheduled && reminderEnabled && !reminderTime) {
            setError('Selecciona la hora del recordatorio.');
            return;
        }

        setSaving(true);

        try {
            await onSave({
                title: title.trim(),
                recipient: recipient.trim(),
                sender: sender.trim(),
                content: content.trim(),
                templateId,
                openDate: scheduled ? openDate : '',
                reminderEnabled: scheduled && reminderEnabled,
                reminderTime
            });
        } catch (error) {
            setError(
                error.message || 'No se pudo guardar la carta.'
            );
        } finally {
            setSaving(false);
        }
    }

    return (
        <motion.form
            className="letter-form"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleSubmit}
        >
            <div className="lf-heading">
                <div className="lf-heading-icon">
                    <Mail size={27} />
                </div>

                <div>
                    <h2>
                        {initialData
                            ? 'Editar carta'
                            : 'Una carta para ti'}
                    </h2>

                    <p>Palabras que merecen quedarse.</p>
                </div>

                <button
                    type="button"
                    className="lf-close"
                    onClick={onCancel}
                    aria-label="Cerrar"
                >
                    <X size={22} />
                </button>
            </div>

            <label className="lf-field">
                <span>Título de la carta</span>

                <input
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    placeholder="Algo que quiero decirte..."
                    maxLength={100}
                    required
                />
            </label>

            <div className="lf-names">
                <label className="lf-field">
                    <span>De</span>

                    <input
                        value={sender}
                        onChange={e => setSender(e.target.value)}
                        maxLength={50}
                        required
                    />
                </label>

                <label className="lf-field">
                    <span>Para</span>

                    <input
                        value={recipient}
                        onChange={e => setRecipient(e.target.value)}
                        maxLength={50}
                        required
                    />
                </label>
            </div>

            <div className="lf-section">
                <h3>
                    <Heart size={17} />
                    Elige tu papel
                </h3>

                <div className="lf-templates">
                    {letterTemplates.map(item => (
                        <motion.button
                            key={item.id}
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            className={`lf-template ${templateId === item.id
                                ? 'selected'
                                : ''
                                }`}
                            onClick={() => setTemplateId(item.id)}
                            aria-pressed={templateId === item.id}
                        >
                            <div
                                className="lf-template-paper"
                                data-template={item.id}
                                style={{
                                    backgroundColor: item.paper,
                                    color: item.ink,
                                    '--paper-accent': item.accent
                                }}
                            >
                                <Heart
                                    size={18}
                                    fill={item.accent}
                                    color={item.accent}
                                />

                                <span />
                                <span />
                                <span />

                                {templateId === item.id && (
                                    <div className="lf-template-check">
                                        <Check size={12} />
                                    </div>
                                )}
                            </div>

                            <small>{item.name}</small>
                        </motion.button>
                    ))}
                </div>
            </div>

            <div className="lf-section">
                <h3>
                    <PenLine size={17} />
                    Escribe desde el corazón
                </h3>

                <div
                    className="lf-paper"
                    data-template={template.id}
                    style={{
                        '--paper': template.paper,
                        '--ink': template.ink,
                        '--paper-accent': template.accent
                    }}
                >
                    <Heart
                        className="lf-paper-heart"
                        size={23}
                    />

                    <div className="lf-paper-title">
                        {title || 'Mi querida persona especial'}
                    </div>

                    <p className="lf-paper-recipient">
                        Para {recipient || 'ti'}:
                    </p>

                    <textarea
                        value={content}
                        onChange={e => setContent(e.target.value)}
                        placeholder="Hoy quiero decirte que..."
                        maxLength={20000}
                        aria-label="Contenido de la carta"
                        required
                    />

                    <div className="lf-signature">
                        Con cariño,
                        <strong>{sender || 'Yo'}</strong>
                    </div>
                </div>

                <small className="lf-character-count">
                    {content.length.toLocaleString('es-PE')}
                    {' / 20,000 caracteres'}
                </small>
            </div>

            <div className="lf-options">
                <div className="lf-option">
                    <Lock size={22} />

                    <div>
                        <strong>Guardar para el futuro</strong>
                        <p>Elige cuándo podrá abrirse.</p>
                    </div>

                    <button
                        type="button"
                        role="switch"
                        aria-label="Programar apertura"
                        aria-checked={scheduled}
                        className={`lf-switch ${scheduled ? 'active' : ''
                            }`}
                        onClick={() => setScheduled(!scheduled)}
                    >
                        <span />
                    </button>
                </div>

                {scheduled && (
                    <motion.div
                        className="lf-scheduled"
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        <label className="lf-field">
                            <span>
                                <CalendarDays size={15} />
                                Fecha de apertura
                            </span>

                            <input
                                type="date"
                                min={today}
                                value={openDate}
                                onChange={e =>
                                    setOpenDate(e.target.value)
                                }
                                required
                            />
                        </label>

                        <div className="lf-option">
                            <Mail size={20} />

                            <div>
                                <strong>Avisarme ese día</strong>
                                <p>Recibe un recordatorio.</p>
                            </div>

                            <button
                                type="button"
                                role="switch"
                                aria-label="Activar recordatorio"
                                aria-checked={reminderEnabled}
                                className={`lf-switch ${reminderEnabled ? 'active' : ''
                                    }`}
                                onClick={() =>
                                    setReminderEnabled(
                                        !reminderEnabled
                                    )
                                }
                            >
                                <span />
                            </button>
                        </div>

                        {reminderEnabled && (
                            <label className="lf-field">
                                <span>Hora del recordatorio</span>

                                <input
                                    type="time"
                                    value={reminderTime}
                                    onChange={e =>
                                        setReminderTime(e.target.value)
                                    }
                                    required
                                />
                            </label>
                        )}
                    </motion.div>
                )}
            </div>

            {error && (
                <p className="lf-error" role="alert">
                    {error}
                </p>
            )}

            <button
                type="submit"
                className="lf-save"
                disabled={saving}
            >
                {saving
                    ? <LoaderCircle size={20} className="lf-spin" />
                    : <Mail size={20} />}

                {saving
                    ? 'Guardando...'
                    : saveLabel || (
                        initialData
                            ? 'Guardar cambios'
                            : 'Sellar mi carta'
                    )}
            </button>
        </motion.form>
    );
}
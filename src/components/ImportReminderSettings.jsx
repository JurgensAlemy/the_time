import {
    Bell,
    BellOff,
    Clock,
    ArrowLeft,
    ArrowRight,
    CheckCircle2
} from 'lucide-react';

import { motion } from 'motion/react';

const reminderOptions = [
    { value: 0, label: 'Al comenzar la clase' },
    { value: 5, label: '5 minutos antes' },
    { value: 15, label: '15 minutos antes' },
    { value: 30, label: '30 minutos antes' },
    { value: 60, label: '1 hora antes' },
    { value: 120, label: '2 horas antes' },
    { value: 1440, label: '1 día antes' }
];

export default function ImportReminderSettings({
    enabled,
    reminders,
    onEnabledChange,
    onRemindersChange,
    onBack,
    onContinue
}) {
    function toggleReminder(value) {
        onRemindersChange(previous =>
            previous.includes(value)
                ? previous.filter(item => item !== value)
                : [...previous, value].sort((a, b) => a - b)
        );
    }

    return (
        <motion.section
            className="ics-container"
            initial={{ opacity: 0, x: 15 }}
            animate={{ opacity: 1, x: 0 }}
        >
            <div className="ics-heading">
                <Bell size={38} />

                <small>PASO 3 DE 4</small>

                <h2>No olvides ninguna clase</h2>

                <p>
                    Personaliza cuándo deseas recibir
                    recordatorios de tus clases.
                </p>
            </div>

            <div className="ics-options">
                <button
                    type="button"
                    className={`ics-option ${enabled ? 'selected' : ''}`}
                    onClick={() => onEnabledChange(true)}
                >
                    <Bell size={25} />

                    <div className="ics-info">
                        <strong>Activar recordatorios</strong>
                        <small>
                            Recibe avisos antes de tus clases.
                        </small>
                    </div>

                    {enabled && <CheckCircle2 size={22} />}
                </button>

                <button
                    type="button"
                    className={`ics-option ${!enabled ? 'selected' : ''}`}
                    onClick={() => onEnabledChange(false)}
                >
                    <BellOff size={25} />

                    <div className="ics-info">
                        <strong>Sin recordatorios</strong>
                        <small>
                            Solo registrar mis horarios.
                        </small>
                    </div>

                    {!enabled && <CheckCircle2 size={22} />}
                </button>
            </div>

            {enabled && (
                <motion.div
                    className="irs-settings"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                >
                    <h3>
                        <Clock size={19} />
                        ¿Cuándo quieres recibir avisos?
                    </h3>

                    <p>
                        Puedes seleccionar varias opciones.
                    </p>

                    <div className="irs-options">
                        {reminderOptions.map(option => (
                            <button
                                type="button"
                                key={option.value}
                                className={`irs-chip ${reminders.includes(option.value)
                                    ? 'selected'
                                    : ''
                                    }`}
                                onClick={() =>
                                    toggleReminder(option.value)
                                }
                            >
                                {reminders.includes(option.value) && (
                                    <CheckCircle2 size={16} />
                                )}

                                {option.label}
                            </button>
                        ))}
                    </div>

                    <div className="irs-notice">
                        <Bell size={18} />

                        <span>
                            Esta configuración se aplicará a
                            todas las clases importadas.
                            Podrás modificarla individualmente
                            después.
                        </span>
                    </div>
                </motion.div>
            )}

            {enabled && reminders.length === 0 && (
                <div
                    role="alert"
                    style={{
                        padding: 14,
                        borderRadius: 12,
                        background: 'rgba(251, 191, 36, 0.08)',
                        border: '1px solid rgba(251, 191, 36, 0.35)',
                        color: 'var(--warning)',
                        fontSize: 13,
                        lineHeight: 1.6
                    }}
                >
                    Selecciona al menos un tiempo de aviso
                    o desactiva los recordatorios para continuar.
                </div>
            )}

            <div className="ics-actions">
                <button
                    type="button"
                    className="ics-back"
                    onClick={onBack}
                >
                    <ArrowLeft size={18} />
                    Atrás
                </button>

                <button
                    type="button"
                    className="primary-button"
                    disabled={enabled && reminders.length === 0}
                    onClick={onContinue}
                >
                    Continuar
                    <ArrowRight size={18} />
                </button>
            </div>
        </motion.section>
    );
}
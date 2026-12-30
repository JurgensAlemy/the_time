
import { motion } from 'motion/react';
import {
    X, CalendarDays, Clock, Bell,
    MapPin, Flag, CheckCircle2, Pencil,
    Trash2, Plus, RotateCcw, AlertCircle
} from 'lucide-react';
import { getActivityStatus } from '../services/statisticsService';

const categories = {
    personal: 'Personal',
    university: 'Estudios',
    dalia: 'Persona especial',
    work: 'Trabajo',
    other: 'Otros'
};

const colors = {
    personal: 'var(--primary)',
    university: '#60a5fa',
    dalia: 'var(--special-accent)',
    work: '#34d399',
    other: '#fbbf24'
};

export default function EventDetails({
    profile,
    date,
    events = [],
    now = new Date(),
    onClose,
    onComplete,
    onEdit,
    onDelete,
    onReopen,
    onCreate
}) {
    if (!date) return null;

    const formattedDate = new Date(
        `${date}T12:00:00`
    ).toLocaleDateString('es-PE', {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
    });

    return (
        <div
            className="event-modal-overlay"
            onClick={onClose}
        >
            <motion.section
                className="event-modal"
                initial={{ y: 100, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.25 }}
                onClick={e => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Actividades del día"
            >
                <div className="event-modal-handle" />

                <div className="event-modal-header">
                    <span>MI AGENDA</span>

                    <button
                        className="icon-button"
                        onClick={onClose}
                        aria-label="Cerrar"
                    >
                        <X size={21} />
                    </button>
                </div>

                <h2 className="event-modal-date">
                    {formattedDate}
                </h2>

                <p className="event-modal-subtitle">
                    {events.length} {
                        events.length === 1
                            ? 'actividad programada'
                            : 'actividades programadas'
                    }
                </p>

                <div className="event-modal-list">
                    {events.length === 0 && (
                        <div className="empty-state">
                            <CalendarDays size={34} />
                            <h3>Tu día está libre</h3>
                            <p>No tienes actividades programadas.</p>
                        </div>
                    )}

                    {events.map(event => {
                        const color =
                            colors[event.category] || colors.other;

                        const status = getActivityStatus(event, now);

                        const StatusIcon =
                            status === 'completed'
                                ? CheckCircle2
                                : status === 'overdue'
                                    ? AlertCircle
                                    : Clock;

                        const statusLabel =
                            status === 'completed'
                                ? 'Completada'
                                : status === 'overdue'
                                    ? 'Vencida'
                                    : 'Pendiente';

                        return (
                            <article
                                className={`event-detail-card ${status}`}
                                key={event.id}
                            >
                                <div className="event-detail-heading">
                                    <div
                                        className="event-detail-icon"
                                        style={{
                                            color,
                                            background: `color-mix(in srgb, ${color} 13%, transparent)`
                                        }}
                                    >
                                        <CalendarDays size={24} />
                                    </div>

                                    <div>
                                        <span style={{ color }}>
                                            {event.category === 'dalia'
                                                ? profile?.specialPersonName || 'Persona especial'
                                                : categories[event.category] || 'Otros'}
                                        </span>

                                        <h3>{event.title}</h3>

                                        <div className={`event-detail-status ${status}`}>
                                            <StatusIcon size={14} />
                                            {statusLabel}
                                        </div>

                                        {event.description && (
                                            <p>{event.description}</p>
                                        )}
                                    </div>
                                </div>

                                <div className="event-detail-info">
                                    <div>
                                        <Clock size={18} />
                                        <span>
                                            {event.time
                                                ? `${event.time.slice(0, 5)}${event.endTime
                                                    ? ` - ${event.endTime.slice(0, 5)}`
                                                    : ''
                                                }`
                                                : 'Todo el día'}
                                        </span>
                                    </div>

                                    <div>
                                        <Bell size={18} />
                                        <span>
                                            {event.reminders?.length || 0}
                                            {' recordatorio(s)'}
                                        </span>
                                    </div>

                                    <div>
                                        <MapPin size={18} />
                                        <span>
                                            {event.location || 'Sin ubicación'}
                                        </span>
                                    </div>

                                    <div>
                                        <Flag size={18} />
                                        <span>
                                            Prioridad: {
                                                ({
                                                    high: 'Alta',
                                                    medium: 'Media',
                                                    low: 'Baja',
                                                    normal: 'Normal'
                                                })[event.priority] || 'Normal'
                                            }
                                        </span>
                                    </div>
                                </div>

                                {event.status === 'completed' ? (
                                    onReopen && (
                                        <button
                                            className="secondary-button full-button"
                                            onClick={() => onReopen(event.id)}
                                        >
                                            <RotateCcw size={18} />
                                            Marcar como pendiente
                                        </button>
                                    )
                                ) : (
                                    onComplete && (
                                        <button
                                            className="primary-button full-button"
                                            onClick={() => onComplete(event.id)}
                                        >
                                            <CheckCircle2 size={18} />
                                            Marcar como completada
                                        </button>
                                    )
                                )}

                                <div className="event-detail-actions">
                                    {onEdit && (
                                        <button
                                            onClick={() => onEdit(event)}
                                        >
                                            <Pencil size={17} />
                                            Editar
                                        </button>
                                    )}

                                    {onDelete && (
                                        <button
                                            className="event-delete-button"
                                            onClick={() => onDelete(event.id)}
                                        >
                                            <Trash2 size={17} />
                                            Eliminar
                                        </button>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>

                {onCreate && (
                    <button
                        className="event-add-button"
                        onClick={() => onCreate(date)}
                    >
                        <Plus size={19} />
                        Añadir actividad a este día
                    </button>
                )}
            </motion.section>
        </div>
    );
}

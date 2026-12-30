import { useState } from 'react';
import {
    Archive,
    ArrowLeft,
    CalendarDays,
    CheckCircle2,
    Clock,
    AlertCircle,
    ChevronLeft,
    ChevronRight
} from 'lucide-react';

import { getActivityStatus } from '../services/statisticsService';

export default function StatisticsHistory({
    events = [],
    filter = 'all',
    label,
    now = new Date(),
    onClose
}) {
    const [page, setPage] = useState(1);

    const filtered = events
        .filter(event =>
            filter === 'all' ||
            getActivityStatus(event, now) === filter
        )
        .sort((a, b) =>
            `${b.date}T${b.time || '00:00'}`
                .localeCompare(
                    `${a.date}T${a.time || '00:00'}`
                )
        );

    const titles = {
        all: 'Todas las actividades',
        completed: 'Actividades completadas',
        pending: 'Actividades pendientes',
        overdue: 'Actividades vencidas'
    };

    const pageCount = Math.max(
        1,
        Math.ceil(filtered.length / 10)
    );

    const currentPage = Math.min(page, pageCount);

    const visible = filtered.slice(
        (currentPage - 1) * 10,
        currentPage * 10
    );

    const archivedCount = filtered.filter(
        event => event.archivedAt
    ).length;

    return (
        <section className="sth-page">

            <button
                type="button"
                className="sth-back"
                onClick={onClose}
            >
                <ArrowLeft size={19} />
                Volver a estadísticas
            </button>

            <div className="sth-header">
                <CalendarDays size={28} />

                <h2>{titles[filter]}</h2>

                <p>{label || 'Historial de actividades'}</p>

                <div className="sth-counts">
                    <span>{filtered.length} actividades</span>
                    <span>{archivedCount} archivadas</span>
                </div>
            </div>

            <div className="sth-notice">
                <Archive size={18} />
                <span>
                    Esta vista es de solo lectura.
                    Puedes restaurar tus actividades
                    archivadas desde Almacenamiento.
                </span>
            </div>

            <div className="sth-list">

                {visible.length === 0 && (
                    <div className="sth-empty">
                        <CalendarDays size={32} />
                        <h3>No hay actividades</h3>
                        <p>No existen registros en este periodo.</p>
                    </div>
                )}

                {visible.map(event => {
                    const status = getActivityStatus(
                        event,
                        now
                    );

                    const Icon = event.archivedAt
                        ? Archive
                        : status === 'completed'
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
                            key={event.id}
                            className={
                                `sth-card ${event.archivedAt
                                    ? 'archived'
                                    : status}`
                            }
                        >
                            <div className="sth-icon">
                                <Icon size={22} />
                            </div>

                            <div className="sth-content">
                                <strong>{event.title}</strong>

                                <small>
                                    {new Date(
                                        `${event.date}T12:00:00`
                                    ).toLocaleDateString(
                                        'es-PE'
                                    )}
                                    {' · '}
                                    {event.allDay || !event.time
                                        ? 'Todo el día'
                                        : event.time}
                                </small>

                                {event.description && (
                                    <p>{event.description}</p>
                                )}

                                <div className="sth-tags">
                                    <span className={status}>
                                        {statusLabel}
                                    </span>

                                    {event.archivedAt && (
                                        <span className="archived">
                                            Archivada
                                        </span>
                                    )}
                                </div>
                            </div>
                        </article>
                    );
                })}
            </div>

            {pageCount > 1 && (
                <div className="sth-pagination">
                    <button
                        type="button"
                        aria-label="Página anterior"
                        disabled={currentPage === 1}
                        onClick={() => setPage(currentPage - 1)}
                    >
                        <ChevronLeft size={20} />
                    </button>

                    <span>{currentPage} / {pageCount}</span>

                    <button
                        type="button"
                        aria-label="Página siguiente"
                        disabled={currentPage === pageCount}
                        onClick={() => setPage(currentPage + 1)}
                    >
                        <ChevronRight size={20} />
                    </button>
                </div>
            )}

        </section>
    );
}
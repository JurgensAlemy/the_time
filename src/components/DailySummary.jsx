import { uiT } from "../services/i18n";
import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
    Sparkles,
    CalendarDays,
    CheckCircle2,
    Clock,
    AlertCircle,
    GraduationCap,
    ChevronRight,
    Sunrise
} from 'lucide-react';

import {
    getDailySummary,
    getDailyMessage
} from '../services/dailySummaryService';

import '../styles/daily-summary.css';

export default function DailySummary({
    profile,
    onOpenActivities,
    onOpenStudies
}) {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => {
            setNow(new Date());
        }, 30000);

        return () => clearInterval(timer);
    }, []);

    const summary = useLiveQuery(
        () => getDailySummary(profile, now),
        [profile, now]
    );

    if (!summary) return null;

    const message = getDailyMessage(summary);

    const cards = [
        {
            label: uiT('Pendientes hoy'),
            value: summary.pending.length,
            icon: Clock,
            color: 'var(--primary)',
            filter: 'pending'
        },
        {
            label: uiT('Completadas hoy'),
            value: summary.completed.length,
            icon: CheckCircle2,
            color: 'var(--success)',
            filter: 'completed'
        },
        {
            label: uiT('Vencidas'),
            value: summary.overdue.length,
            icon: AlertCircle,
            color: 'var(--danger)',
            filter: 'overdue'
        }
    ];

    function openActivities(filter) {
        onOpenActivities?.({
            filter,
            start: filter === 'overdue' ? null : summary.date,
            end: filter === 'overdue' ? null : summary.date,
            label: uiT('Actividades de hoy')
        });
    }

    return (
        <section className="ds-panel">

            <div className="ds-header">
                <div className="ds-header-icon">
                    <Sunrise size={25} />
                </div>

                <div>
                    <span>{uiT("TU DÍA EN UN VISTAZO")}</span>
                    <h2>{uiT("Resumen diario")}</h2>
                </div>

                <Sparkles
                    className="ds-sparkle"
                    size={21}
                />
            </div>

            <div className={`ds-message ${message.type}`}>
                <strong>{message.title}</strong>
                <p>{message.message}</p>
            </div>

            <div className="ds-stats">
                {cards.map(({
                    label,
                    value,
                    icon: Icon,
                    color,
                    filter
                }) => (
                    <button
                        type="button"
                        key={filter}
                        className="ds-stat"
                        onClick={() => openActivities(filter)}
                    >
                        <Icon size={21} style={{ color }} />
                        <strong>{value}</strong>
                        <span>{label}</span>
                    </button>
                ))}
            </div>

            <div className="ds-progress">
                <div className="ds-progress-heading">
                    <span>{uiT("Progreso de hoy")}</span>
                    <strong>{summary.progress}%</strong>
                </div>

                <div className="ds-progress-track">
                    <div
                        className="ds-progress-fill"
                        style={{
                            width: `${summary.progress}%`
                        }}
                    />
                </div>

                <small>
                    {summary.completed.length}{uiT(" de ")}{summary.total}
                    {uiT(' actividades completadas')}
                </small>
            </div>

            {summary.nextActivity && (
                <button
                    type="button"
                    className="ds-next"
                    onClick={() => openActivities('pending')}
                >
                    <div className="ds-next-icon">
                        <CalendarDays size={22} />
                    </div>

                    <div className="ds-next-content">
                        <span>{uiT("Próxima actividad")}</span>

                        <strong>
                            {summary.nextActivity.title}
                        </strong>

                        <small>
                            {summary.nextActivity.time ||
                                uiT('Todo el día')}
                        </small>
                    </div>

                    <ChevronRight size={18} />
                </button>
            )}

            {profile?.studiesEnabled && (
                <div className="ds-classes">

                    <div className="ds-classes-heading">
                        <GraduationCap size={21} />
                        <h3>{uiT("Clases de hoy")}</h3>

                        <span>{summary.classes.length}</span>
                    </div>

                    {summary.classes.length === 0 ? (
                        <p className="ds-empty">{uiT("No tienes clases programadas hoy.")}</p>
                    ) : (
                        summary.classes.map(item => (
                            <button
                                type="button"
                                key={item.id}
                                className="ds-class"
                                onClick={() => onOpenStudies?.()}
                            >
                                <div className="ds-class-time">
                                    <strong>{item.startTime}</strong>
                                    <span>{item.endTime}</span>
                                </div>

                                <div className="ds-class-content">
                                    <strong>{item.course}</strong>
                                    <span>
                                        {item.room || uiT('Sin aula asignada')}
                                    </span>
                                </div>

                                <ChevronRight size={16} />
                            </button>
                        ))
                    )}
                </div>
            )}

        </section>
    );
}
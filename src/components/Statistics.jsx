import { uiT, uiFmt } from "../services/i18n";
import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    BarChart3,
    CheckCircle2,
    Clock,
    AlertCircle,
    CalendarDays,
    TrendingUp,
    Archive
} from 'lucide-react';

import {
    getStatistics,
    getStatisticsComparison
} from '../services/statisticsService';
import StatisticsCharts from './StatisticsCharts';
import StatisticsHistory from './StatisticsHistory';
import '../styles/statistics.css';

const periods = [
    { value: 'week', label: uiT('Esta semana') },
    { value: 'month', label: uiT('Este mes') },
    { value: 'last30', label: uiT('Últimos 30 días') },
    { value: 'all', label: uiT('Todo') }
];

export default function Statistics({
    profile,
    onOpenActivities
}) {
    const [period, setPeriod] = useState(() => {
        const savedPeriod = localStorage.getItem(
            'thetime_statistics_period'
        );

        return periods.some(item => item.value === savedPeriod)
            ? savedPeriod
            : 'week';
    });

    const [historyFilter, setHistoryFilter] = useState(null);

    useEffect(() => {
        localStorage.setItem(
            'thetime_statistics_period',
            period
        );
    }, [period]);

    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => {
            setNow(new Date());
        }, 30000);

        return () => clearInterval(timer);
    }, []);

    const statistics = useLiveQuery(
        () => getStatistics(period, profile, now),
        [
            period,
            profile?.studiesEnabled,
            profile?.specialSectionEnabled,
            now
        ]
    );

    const comparison = useLiveQuery(
        () => getStatisticsComparison(period, profile, now),
        [
            period,
            profile?.studiesEnabled,
            profile?.specialSectionEnabled,
            now
        ]
    );

    if (!statistics) {
        return (
            <div className="st-empty">{uiT("Calculando tus estadísticas...")}</div>
        );
    }

    if (historyFilter !== null) {
        return (
            <StatisticsHistory
                events={statistics.events}
                filter={historyFilter}
                label={periods.find(
                    item => item.value === period
                )?.label}
                now={now}
                onClose={() => setHistoryFilter(null)}
            />
        );
    }

    const cards = [
        {
            label: uiT('Actividades'),
            value: statistics.total,
            icon: CalendarDays,
            color: 'var(--primary)',
            filter: 'all'
        },
        {
            label: uiT('Completadas'),
            value: statistics.completed,
            icon: CheckCircle2,
            color: 'var(--success)',
            filter: 'completed'
        },
        {
            label: uiT('Pendientes'),
            value: statistics.pending,
            icon: Clock,
            color: 'var(--warning)',
            filter: 'pending'
        },
        {
            label: uiT('Vencidas'),
            value: statistics.overdue,
            icon: AlertCircle,
            color: 'var(--danger)',
            filter: 'overdue'
        }
    ];

    return (
        <div className="statistics-page">

            <section className="st-hero">
                <div className="st-hero-icon">
                    <BarChart3 size={28} />
                </div>

                <span>{uiT("CONOCE TU PROGRESO")}</span>
                <h2>{uiT("Cada pequeño paso cuenta.")}</h2>
                <p>{uiT("Descubre cómo organizas tu tiempo y cuánto has avanzado.")}</p>
            </section>

            <div className="st-periods">
                {periods.map(item => (
                    <button
                        type="button"
                        key={item.value}
                        className={
                            period === item.value
                                ? 'active'
                                : ''
                        }
                        onClick={() => setPeriod(item.value)}
                    >
                        {item.label}
                    </button>
                ))}
            </div>

            <div className="st-stats-grid">
                {cards.map(({ label, value, icon: Icon, color, filter }) => (
                    <button
                        type="button"
                        className="st-stat-card st-stat-clickable"
                        key={label}
                        onClick={() => setHistoryFilter(filter)}
                    >
                        <div className="st-stat-icon" style={{ color }}>
                            <Icon size={23} />
                        </div>

                        <strong>{value}</strong>
                        <span>{label}</span>

                        <span className="st-stat-link">{uiT("Ver actividades →")}</span>
                    </button>
                ))}
            </div>

            <div className="st-history-info">
                <Archive size={20} />

                <div>
                    <strong>{uiT("Tu historial se conserva")}</strong>
                    <p>{uiT("Las actividades archivadas también forman parte de tus estadísticas y tu progreso.")}</p>
                </div>
            </div>

            <section className="st-panel st-completion">
                <div className="st-completion-info">
                    <TrendingUp size={23} />
                    <h3>{uiT("Tu nivel de cumplimiento")}</h3>

                    <p>
                        {statistics.completed}{uiT(" de ")}{statistics.total}
                        {' '}{uiT("actividades completadas.")}</p>
                </div>

                <div
                    className="st-progress-ring"
                    style={{
                        '--progress': `${statistics.completionRate}%`
                    }}
                >
                    <div className="st-progress-center">
                        <strong>
                            {statistics.completionRate}%
                        </strong>
                        <span>{uiT("Completado")}</span>
                    </div>
                </div>
            </section>

            {comparison && (
                <section className="st-panel st-comparison">
                    <h3>{uiT("Tu evolución")}</h3>
                    <p>{uiT("Comparación con el periodo anterior")}</p>

                    <div className="st-comparison-grid">
                        <div>
                            <span>{uiT("Periodo anterior")}</span>
                            <strong>
                                {comparison.previous.total > 0
                                    ? `${comparison.previous.completionRate}%`
                                    : '—'}
                            </strong>
                        </div>

                        <div>
                            <span>{uiT("Periodo actual")}</span>
                            <strong>
                                {comparison.current.total > 0
                                    ? `${comparison.current.completionRate}%`
                                    : '—'}
                            </strong>
                        </div>
                    </div>

                    <div className="st-comparison-result">
                        <TrendingUp size={19} />

                        <span>
                            {comparison.previous.total === 0
                                ? uiT('Aún no tienes datos del periodo anterior.')
                                : comparison.difference > 0
                                    ? uiFmt("Mejoraste {{0}} puntos porcentuales.",(comparison.difference))
                                    : comparison.difference < 0
                                        ? uiFmt("Tu cumplimiento disminuyó {{0}} puntos porcentuales.",(Math.abs(comparison.difference)))
                                        : uiT('Mantienes tu nivel de cumplimiento.')}
                        </span>
                    </div>
                </section>
            )}

            <StatisticsCharts
                events={statistics.events}
                profile={profile}
                now={now}
            />

        </div>
    );
}
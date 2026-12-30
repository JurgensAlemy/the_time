import { format, parseISO } from 'date-fns';
import { isOverdue } from '../services/statisticsService';

const categories = {
    personal: { label: 'Personal', color: 'var(--primary)' },
    university: { label: 'Estudios', color: '#60a5fa' },
    dalia: { label: 'Persona especial', color: 'var(--special-accent)' },
    work: { label: 'Trabajo', color: '#34d399' },
    other: { label: 'Otros', color: '#fbbf24' }
};

export default function StatisticsCharts({ events, profile, now }) {
    const days = {};

    for (const event of events) {
        if (!days[event.date]) {
            days[event.date] = {
                completed: 0,
                pending: 0,
                overdue: 0
            };
        }

        const status = event.status === 'completed'
            ? 'completed'
            : isOverdue(event, now)
                ? 'overdue'
                : 'pending';

        days[event.date][status]++;
    }

    const dailyData = Object.entries(days)
        .sort(([a], [b]) => a.localeCompare(b));

    const max = Math.max(
        1,
        ...dailyData.map(([, item]) =>
            item.completed + item.pending + item.overdue
        )
    );

    const categoryData = Object.entries(categories)
        .map(([key, category]) => ({
            ...category,
            label: key === 'dalia'
                ? profile?.specialPersonName || category.label
                : category.label,
            count: events.filter(event =>
                (categories[event.category]
                    ? event.category
                    : 'other') === key
            ).length
        }))
        .filter(item => item.count > 0);

    return (
        <div className="st-charts">

            <section className="st-panel">
                <h3>Actividad por día</h3>
                <p>Distribución de tus compromisos</p>

                {dailyData.length ? (
                    <>
                        <div className="st-chart-scroll">
                            <div className="st-bar-chart">
                                {dailyData.map(([date, item]) => (
                                    <div
                                        className="st-bar-column"
                                        key={date}
                                    >
                                        <div className="st-bar-track">
                                            {['overdue', 'pending', 'completed']
                                                .map(status => (
                                                    <div
                                                        key={status}
                                                        className={`st-bar ${status}`}
                                                        style={{
                                                            height: `${item[status] / max * 100}%`
                                                        }}
                                                        title={`${status}: ${item[status]}`}
                                                    />
                                                ))}
                                        </div>

                                        <span>
                                            {format(parseISO(date), 'dd/MM')}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="st-legend">
                            <span className="completed">Completadas</span>
                            <span className="pending">Pendientes</span>
                            <span className="overdue">Vencidas</span>
                        </div>
                    </>
                ) : (
                    <div className="st-empty">
                        No hay actividades en este periodo.
                    </div>
                )}
            </section>

            <section className="st-panel">
                <h3>Actividades por categoría</h3>
                <p>Cómo distribuyes tu tiempo</p>

                {categoryData.length ? (
                    <div className="st-category-list">
                        {categoryData.map(item => (
                            <div
                                className="st-category"
                                key={item.label}
                            >
                                <div className="st-category-heading">
                                    <span>{item.label}</span>
                                    <strong>{item.count}</strong>
                                </div>

                                <div className="st-category-track">
                                    <div
                                        style={{
                                            width: `${item.count / events.length * 100}%`,
                                            background: item.color
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="st-empty">
                        Todavía no hay datos para mostrar.
                    </div>
                )}
            </section>
        </div>
    );
}
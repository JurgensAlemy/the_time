import { uiT } from "../services/i18n";
import { format, parseISO } from 'date-fns';
import { isOverdue } from '../services/statisticsService';

const categories = {
    personal: { label: 'Personal', color: 'var(--primary)' },
    university: { label: uiT('Estudios'), color: '#60a5fa' },
    dalia: { label: uiT('Persona especial'), color: 'var(--special-accent)' },
    work: { label: uiT('Trabajo'), color: '#34d399' },
    other: { label: uiT('Otros'), color: '#fbbf24' }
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
                <h3>{uiT("Actividad por día")}</h3>
                <p>{uiT("Distribución de tus compromisos")}</p>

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
                            <span className="completed">{uiT("Completadas")}</span>
                            <span className="pending">{uiT("Pendientes")}</span>
                            <span className="overdue">{uiT("Vencidas")}</span>
                        </div>
                    </>
                ) : (
                    <div className="st-empty">{uiT("No hay actividades en este periodo.")}</div>
                )}
            </section>

            <section className="st-panel">
                <h3>{uiT("Actividades por categoría")}</h3>
                <p>{uiT("Cómo distribuyes tu tiempo")}</p>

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
                    <div className="st-empty">{uiT("Todavía no hay datos para mostrar.")}</div>
                )}
            </section>
        </div>
    );
}
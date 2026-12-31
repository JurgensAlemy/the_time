import { uiT, uiFmt } from "../services/i18n";
import { CalendarDays, Clock, MapPin } from 'lucide-react';
import { motion } from 'motion/react';

function toMinutes(time) {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
}

function formatHour(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;

    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function getClassLayout(item, schedules) {
    const start = toMinutes(item.startTime);
    const end = toMinutes(item.endTime);

    const overlapping = schedules
        .filter(other =>
            Number(other.day) === Number(item.day) &&
            toMinutes(other.startTime) < end &&
            toMinutes(other.endTime) > start
        )
        .sort((a, b) =>
            a.startTime.localeCompare(b.startTime) ||
            Number(a.id) - Number(b.id)
        );

    const index = overlapping.findIndex(
        other => other.id === item.id
    );

    const width = 100 / overlapping.length;

    return {
        left: `calc(${index * width}% + 3px)`,
        width: `calc(${width}% - 6px)`,
        right: 'auto'
    };
}

const days = [
    { id: 1, name: uiT('Lunes'), short: 'Lun' },
    { id: 2, name: uiT('Martes'), short: 'Mar' },
    { id: 3, name: uiT('Miércoles'), short: 'Mié' },
    { id: 4, name: uiT('Jueves'), short: 'Jue' },
    { id: 5, name: uiT('Viernes'), short: 'Vie' },
    { id: 6, name: uiT('Sábado'), short: 'Sáb' },
    { id: 0, name: uiT('Domingo'), short: 'Dom' }
];

export default function WeeklyScheduleGrid({
    schedules = [],
    courses = [],
    onSelect
}) {
    const today = new Date().getDay();
    const hourHeight = 80;

    const validSchedules = schedules.filter(item =>
        item.startTime &&
        item.endTime &&
        toMinutes(item.endTime) > toMinutes(item.startTime)
    );

    const firstHour = validSchedules.length
        ? Math.floor(Math.min(
            ...validSchedules.map(item => toMinutes(item.startTime))
        ) / 60) * 60
        : 8 * 60;

    const lastHour = validSchedules.length
        ? Math.ceil(Math.max(
            ...validSchedules.map(item => toMinutes(item.endTime))
        ) / 60) * 60
        : 20 * 60;

    const hours = [];

    for (let time = firstHour; time <= lastHour; time += 60) {
        hours.push(time);
    }

    const gridHeight =
        ((lastHour - firstHour) / 60) * hourHeight;

    return (
        <motion.section
            className="wsg-container"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
        >
            <div className="wsg-heading">
                <CalendarDays size={22} />

                <div>
                    <h3>{uiT("Tu semana de un vistazo")}</h3>
                    <p>{uiT("Consulta la distribución de tus clases.")}</p>
                </div>
            </div>

            {validSchedules.length === 0 ? (
                <div className="wsg-empty">
                    <CalendarDays size={38} />
                    <h4>{uiT("Tu semana está libre")}</h4>
                    <p>{uiT("Registra una clase para visualizarla aquí.")}</p>
                </div>
            ) : (
                <>
                    <div className="wsg-scroll">
                        <div className="wsg-grid">

                            <div className="wsg-header">
                                <div className="wsg-time-heading">
                                    <Clock size={16} />
                                </div>

                                {days.map(day => (
                                    <div
                                        key={day.id}
                                        className={`wsg-day-heading ${day.id === today ? 'today' : ''
                                            }`}
                                    >
                                        <strong>{day.short}</strong>

                                        {day.id === today && (
                                            <small>{uiT("Hoy")}</small>
                                        )}
                                    </div>
                                ))}
                            </div>

                            <div
                                className="wsg-body"
                                style={{ height: gridHeight }}
                            >
                                <div className="wsg-time-column">
                                    {hours.map(time => (
                                        <span
                                            key={time}
                                            style={{
                                                top: ((time - firstHour) / 60) * hourHeight
                                            }}
                                        >
                                            {formatHour(time)}
                                        </span>
                                    ))}
                                </div>

                                {days.map(day => (
                                    <div
                                        key={day.id}
                                        className={`wsg-day-column ${day.id === today ? 'today' : ''
                                            }`}
                                    >
                                        {hours.map(time => (
                                            <div
                                                key={time}
                                                className="wsg-hour-line"
                                                style={{
                                                    top: ((time - firstHour) / 60) * hourHeight
                                                }}
                                            />
                                        ))}

                                        {validSchedules
                                            .filter(item =>
                                                Number(item.day) === day.id
                                            )
                                            .map(item => {
                                                const course = courses.find(
                                                    course =>
                                                        Number(course.id) === Number(item.courseId)
                                                );

                                                const start = toMinutes(item.startTime);
                                                const end = toMinutes(item.endTime);

                                                const top =
                                                    ((start - firstHour) / 60) * hourHeight;

                                                const height =
                                                    ((end - start) / 60) * hourHeight;

                                                return (
                                                    <button
                                                        type="button"
                                                        key={item.id}
                                                        className={`wsg-class ${height < 65 ? 'compact' : ''}`}
                                                        onClick={() => onSelect?.(item)}
                                                        aria-label={uiFmt("{{0}}, {{1}} a {{2}}",(course?.name || item.course),(item.startTime),(item.endTime))}
                                                        style={{
                                                            ...getClassLayout(item, validSchedules),
                                                            top: top + 2,
                                                            height: Math.max(height - 4, 1),
                                                            '--class-color':
                                                                course?.color || 'var(--accent)'
                                                        }}
                                                    >
                                                        <strong>
                                                            {course?.name || item.course}
                                                        </strong>

                                                        <span>
                                                            {item.startTime} - {item.endTime}
                                                        </span>

                                                        {item.room && height >= 65 && (
                                                            <small>
                                                                <MapPin size={11} />
                                                                {item.room}
                                                            </small>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    <p className="wsg-hint">{uiT("Desliza horizontalmente para ver toda la semana. Toca una clase para consultar sus detalles.")}</p>

                    <div className="wsg-legend">
                        {courses
                            .filter(course =>
                                validSchedules.some(item =>
                                    Number(item.courseId) === Number(course.id)
                                )
                            )
                            .map(course => (
                                <div key={course.id}>
                                    <span
                                        style={{
                                            background:
                                                course.color || 'var(--accent)'
                                        }}
                                    />
                                    {course.name}
                                </div>
                            ))}
                    </div>
                </>
            )}
        </motion.section>
    );
}
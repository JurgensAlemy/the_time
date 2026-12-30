import {
    CheckCircle2,
    BookOpen,
    CalendarDays,
    Layers,
    RefreshCw,
    ShieldCheck,
    AlertTriangle,
    ArrowRight
} from 'lucide-react';

import { motion } from 'motion/react';

export default function ImportSuccess({
    summary,
    cycle,
    notificationWarning,
    onFinish
}) {
    const stats = [
        {
            icon: BookOpen,
            value: summary.createdCourses,
            label: 'Cursos nuevos'
        },
        {
            icon: Layers,
            value: summary.reusedCourses,
            label: 'Cursos conservados'
        },
        {
            icon: CalendarDays,
            value: summary.createdSchedules,
            label: 'Horarios registrados'
        },
        {
            icon: ShieldCheck,
            value: summary.skippedSchedules,
            label: 'Duplicados evitados'
        }
    ];

    return (
        <motion.section
            className="ics-container"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
        >
            <div className="isu-hero">
                <motion.div
                    className="isu-icon"
                    initial={{ scale: 0, rotate: -45 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{
                        type: 'spring',
                        stiffness: 180,
                        damping: 12
                    }}
                >
                    <CheckCircle2 size={54} />
                </motion.div>

                <small>IMPORTACIÓN COMPLETADA</small>

                <h2>¡Todo listo!</h2>

                <p>
                    Tus cursos y horarios se han guardado
                    correctamente.
                </p>
            </div>

            <div className="icf-card">
                <h3>
                    <CalendarDays size={21} />
                    Ciclo académico
                </h3>

                <strong>{cycle?.name}</strong>

                <p>
                    {cycle?.startDate} — {cycle?.endDate}
                </p>

                {summary.createdCycle && (
                    <span className="isu-new-cycle">
                        Nuevo ciclo creado
                    </span>
                )}
            </div>

            <div className="icf-stats">
                {stats.map((item, index) => {
                    const Icon = item.icon;

                    return (
                        <motion.div
                            key={item.label}
                            className="icf-stat"
                            initial={{ opacity: 0, y: 15 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                                delay: 0.15 + index * 0.1
                            }}
                        >
                            <Icon size={24} />
                            <strong>{item.value}</strong>
                            <small>{item.label}</small>
                        </motion.div>
                    );
                })}
            </div>

            {summary.removedSchedules > 0 && (
                <div className="icf-card">
                    <h3>
                        <RefreshCw size={21} />
                        Horarios reemplazados
                    </h3>

                    <p>
                        Se sustituyeron
                        {' '}{summary.removedSchedules}
                        {' '}horarios anteriores.
                    </p>
                </div>
            )}

            {notificationWarning && (
                <div className="ims-warning">
                    <AlertTriangle size={22} />
                    <p>{notificationWarning}</p>
                </div>
            )}

            <div className="isu-protection">
                <ShieldCheck size={24} />

                <div>
                    <strong>Tus datos están protegidos</strong>

                    <p>
                        Tus actividades académicas, notas,
                        eventos personales y demás ciclos
                        se conservaron.
                    </p>
                </div>
            </div>

            <button
                type="button"
                className="primary-button"
                onClick={onFinish}
            >
                Finalizar importación
                <ArrowRight size={19} />
            </button>
        </motion.section>
    );
}
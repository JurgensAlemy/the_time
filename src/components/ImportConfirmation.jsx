import {
    CheckCircle2,
    GraduationCap,
    CalendarDays,
    BookOpen,
    Clock,
    Bell,
    ArrowLeft,
    Download,
    AlertTriangle
} from 'lucide-react';

import { motion } from 'motion/react';
import ImportModeSelector from './ImportModeSelector';

export default function ImportConfirmation({
    courses = [],
    cycle,
    reminderEnabled,
    reminders = [],
    errors = [],
    existingData = null,
    importMode = 'merge',
    onModeChange,
    checkingCycle = false,
    importError = '',
    importing = false,
    onBack,
    onReview,
    onConfirm
}) {
    const totalSessions = courses.reduce(
        (total, course) =>
            total + (course.schedules?.length || 0),
        0
    );

    const totalCredits = courses.reduce(
        (total, course) =>
            total + (Number(course.credits) || 0),
        0
    );

    const totalHours = courses.reduce(
        (total, course) =>
            total + (Number(course.weeklyHours) || 0),
        0
    );

    function formatReminder(value) {
        if (value === 0) return 'Al comenzar la clase';
        if (value === 60) return '1 hora antes';
        if (value === 120) return '2 horas antes';
        if (value === 1440) return '1 día antes';

        return `${value} minutos antes`;
    }

    return (
        <motion.section
            className="ics-container"
            initial={{ opacity: 0, x: 15 }}
            animate={{ opacity: 1, x: 0 }}
        >
            <div className="ics-heading">
                <CheckCircle2 size={42} />

                <small>PASO 4 DE 4</small>

                <h2>Tu horario está casi listo</h2>

                <p>
                    Revisa el resumen antes de importar
                    tus cursos y horarios.
                </p>
            </div>

            <div className="icf-stats">
                <div className="icf-stat">
                    <BookOpen size={23} />
                    <strong>{courses.length}</strong>
                    <small>Cursos</small>
                </div>

                <div className="icf-stat">
                    <CalendarDays size={23} />
                    <strong>{totalSessions}</strong>
                    <small>Sesiones</small>
                </div>

                <div className="icf-stat">
                    <GraduationCap size={23} />
                    <strong>{totalCredits}</strong>
                    <small>Créditos</small>
                </div>

                <div className="icf-stat">
                    <Clock size={23} />
                    <strong>{totalHours}</strong>
                    <small>Horas semanales</small>
                </div>
            </div>

            <div className="icf-card">
                <h3>
                    <GraduationCap size={21} />
                    Ciclo académico
                </h3>

                <strong>{cycle?.name || 'Sin seleccionar'}</strong>

                <p>
                    {cycle?.startDate} — {cycle?.endDate}
                </p>
            </div>

            <div className="icf-card">
                <h3>
                    <Bell size={21} />
                    Recordatorios
                </h3>

                {reminderEnabled ? (
                    <div className="icf-reminders">
                        {reminders.map(value => (
                            <span key={value}>
                                <CheckCircle2 size={15} />
                                {formatReminder(value)}
                            </span>
                        ))}
                    </div>
                ) : (
                    <p>Recordatorios desactivados.</p>
                )}
            </div>

            <div className="icf-card">
                <h3>
                    <BookOpen size={21} />
                    Cursos que se importarán
                </h3>

                <div className="icf-course-list">
                    {courses.map((course, index) => (
                        <div
                            className="icf-course"
                            key={index}
                        >
                            <div>
                                <strong>{course.name}</strong>

                                <small>
                                    {course.schedules?.length || 0}
                                    {' sesiones semanales'}
                                </small>
                            </div>

                            {errors.length > 0 ? (
                                <AlertTriangle
                                    size={18}
                                    style={{ color: 'var(--warning)' }}
                                />
                            ) : (
                                <CheckCircle2 size={18} />
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {checkingCycle ? (
                <div className="icf-card">
                    <p>Comprobando los datos del ciclo...</p>
                </div>
            ) : existingData && (
                <ImportModeSelector
                    existingData={existingData}
                    mode={importMode}
                    onChange={onModeChange}
                />
            )}

            {importError && (
                <div className="icf-errors" role="alert">
                    <p>{importError}</p>
                </div>
            )}

            {errors.length > 0 && (
                <div className="icf-errors" role="alert">
                    <h3>
                        <AlertTriangle size={20} />
                        Hay datos que debes corregir
                    </h3>

                    {errors.map((error, index) => (
                        <p key={index}>• {error}</p>
                    ))}

                    <button
                        type="button"
                        className="ics-back"
                        onClick={onReview}
                    >
                        Revisar cursos y horarios
                    </button>
                </div>
            )}

            <div className="ics-actions">
                <button
                    type="button"
                    className="ics-back"
                    disabled={importing}
                    onClick={onBack}
                >
                    <ArrowLeft size={18} />
                    Atrás
                </button>

                <button
                    type="button"
                    className="primary-button"
                    disabled={
                        importing ||
                        checkingCycle ||
                        !existingData ||
                        !!importError ||
                        errors.length > 0 ||
                        !cycle
                    }
                    onClick={onConfirm}
                >
                    <Download size={18} />

                    {importing
                        ? 'Importando...'
                        : 'Importar horario'}
                </button>
            </div>
        </motion.section>
    );
}
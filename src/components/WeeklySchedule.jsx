import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'motion/react';

import {
    ArrowLeft, CalendarDays, Plus, Clock,
    BookOpen, MapPin, Monitor, Building2,
    Bell, Pencil, Trash2, CheckCircle2,
    GraduationCap, List, LayoutGrid
} from 'lucide-react';

import ScheduleForm from './ScheduleForm';
import WeeklyScheduleGrid from './WeeklyScheduleGrid';

import {
    weekDays,
    createSchedule,
    updateSchedule,
    deleteSchedule,
    formatScheduleTime
} from '../services/scheduleService';

import {
    getSchedulesByCycle
} from '../services/universityService';

import '../styles/weekly-schedule.css';

function getReminderStatus(item) {
    if (!item.reminderEnabled) {
        return {
            type: 'disabled',
            text: 'Recordatorios desactivados'
        };
    }

    switch (item.reminderStatus) {
        case 'scheduled':
            return {
                type: 'success',
                text: `${item.reminderCount || 0} avisos programados`
            };

        case 'configured':
            return {
                type: 'info',
                text: 'Configurados en el navegador'
            };

        case 'inactive':
            return {
                type: 'warning',
                text: 'Ciclo académico inactivo'
            };

        case 'expired':
            return {
                type: 'warning',
                text: 'Sin próximas clases para notificar'
            };

        case 'error':
            return {
                type: 'error',
                text: item.reminderError ||
                    'Error al programar notificaciones'
            };

        default:
            return {
                type: 'info',
                text: 'Pendiente de sincronización'
            };
    }
}

export default function WeeklySchedule({
    cycle,
    courses = [],
    onBack,
    backRef,
    searchTarget,
    onSearchHandled
}) {
    const schedules = useLiveQuery(
        () => getSchedulesByCycle(cycle.id),
        [cycle.id],
        []
    );

    const [selectedDay, setSelectedDay] = useState('all');
    const [viewMode, setViewMode] = useState('list');
    const [selectedClass, setSelectedClass] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (searchTarget?.type !== 'schedule') return;

        const item = schedules.find(
            schedule => String(schedule.id) === String(searchTarget.id)
        );

        if (!item) return;

        setSelectedDay(Number(item.day));
        setViewMode('list');
        setShowForm(false);
        setEditing(null);
        setSelectedClass(item);

        onSearchHandled?.();

    }, [searchTarget, schedules, onSearchHandled]);

    useEffect(() => {
        if (!backRef) return;

        backRef.current = () => {
            if (busy) return;

            if (selectedClass) {
                setSelectedClass(null);
                return;
            }

            if (deleting) {
                setDeleting(null);
                return;
            }

            if (showForm) {
                setShowForm(false);
                setEditing(null);
                setError('');
                return;
            }

            onBack();
        };

        return () => {
            backRef.current = null;
        };

    }, [backRef, busy, deleting, showForm, onBack, selectedClass]);

    const today = new Date().getDay();

    const totalMinutes = schedules.reduce((total, item) => {
        const [startHour, startMinute] =
            item.startTime.split(':').map(Number);

        const [endHour, endMinute] =
            item.endTime.split(':').map(Number);

        return total +
            (endHour * 60 + endMinute) -
            (startHour * 60 + startMinute);
    }, 0);

    const totalHours = Number(
        (totalMinutes / 60).toFixed(2)
    );

    const occupiedDays = new Set(
        schedules.map(item => Number(item.day))
    ).size;

    const visibleDays = weekDays.filter(
        day => selectedDay === 'all' ||
            day.id === Number(selectedDay)
    );

    useEffect(() => {
        if (!toast) return;

        const timer = setTimeout(
            () => setToast(''),
            3500
        );

        return () => clearTimeout(timer);
    }, [toast]);

    function openCreate() {
        setEditing(null);
        setError('');
        setShowForm(true);
    }

    function openEdit(item) {
        setEditing(item);
        setError('');
        setShowForm(true);
    }

    function closeForm() {
        setShowForm(false);
        setEditing(null);
    }

    async function handleSave(data) {
        if (editing) {
            await updateSchedule(editing.id, data);
            setToast('Horario actualizado correctamente.');
        } else {
            await createSchedule(data);
            setToast('Clase registrada correctamente.');
        }

        setSelectedDay(data.day);
        closeForm();
    }

    async function handleDelete() {
        if (!deleting || busy) return;

        setBusy(true);
        setError('');

        try {
            await deleteSchedule(deleting.id);
            setDeleting(null);
            setToast('Horario eliminado correctamente.');
        } catch (error) {
            setError(
                error.message || 'No se pudo eliminar el horario.'
            );

            setDeleting(null);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="weekly-schedule-page">

            {showForm ? (
                <ScheduleForm
                    cycle={cycle}
                    courses={courses}
                    initialData={editing}
                    onSave={handleSave}
                    onCancel={closeForm}
                />
            ) : (
                <motion.div
                    className="ws-content"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                >

                    <div className="ws-header">
                        <button
                            className="ws-back"
                            onClick={onBack}
                            aria-label="Volver a Mis estudios"
                        >
                            <ArrowLeft size={21} />
                        </button>

                        <div>
                            <h2>Mi horario semanal</h2>
                            <p>Organiza tu tiempo académico.</p>
                        </div>
                    </div>

                    {/* PRESENTACIÓN */}

                    <div className="ws-hero">
                        <CalendarDays
                            className="ws-decoration"
                            size={140}
                        />

                        <div className="ws-hero-label">
                            <GraduationCap size={16} />
                            {cycle.name}
                        </div>

                        <h2>Tu semana, a tu ritmo.</h2>

                        <p>
                            Consulta tus clases y aprovecha
                            cada momento de tu día.
                        </p>
                    </div>

                    {/* ESTADÍSTICAS */}

                    <div className="ws-stats">
                        <div>
                            <BookOpen size={21} />
                            <strong>{schedules.length}</strong>
                            <small>Clases</small>
                        </div>

                        <div>
                            <Clock size={21} />
                            <strong>{totalHours}</strong>
                            <small>Horas semanales</small>
                        </div>

                        <div>
                            <CalendarDays size={21} />
                            <strong>{occupiedDays}</strong>
                            <small>Días con clases</small>
                        </div>
                    </div>

                    <button
                        className="ws-add"
                        onClick={openCreate}
                        disabled={courses.length === 0}
                    >
                        <Plus size={21} />
                        Registrar nueva clase
                    </button>

                    {courses.length === 0 && (
                        <p className="ws-hint">
                            Primero debes registrar un curso.
                        </p>
                    )}

                    {/* SELECTOR DE VISTA */}

                    <div className="ws-view-switch">
                        <button
                            type="button"
                            className={viewMode === 'list' ? 'selected' : ''}
                            onClick={() => setViewMode('list')}
                            aria-pressed={viewMode === 'list'}
                        >
                            <List size={18} />
                            Lista
                        </button>

                        <button
                            type="button"
                            className={viewMode === 'grid' ? 'selected' : ''}
                            onClick={() => setViewMode('grid')}
                            aria-pressed={viewMode === 'grid'}
                        >
                            <LayoutGrid size={18} />
                            Horario visual
                        </button>
                    </div>

                    {viewMode === 'grid' && (
                        <WeeklyScheduleGrid
                            schedules={schedules}
                            courses={courses}
                            onSelect={setSelectedClass}
                        />
                    )}

                    {viewMode === 'list' && (
                        <>

                            {/* FILTROS */}

                            <div className="ws-filters">
                                <button
                                    className={
                                        selectedDay === 'all' ? 'selected' : ''
                                    }
                                    onClick={() => setSelectedDay('all')}
                                >
                                    Todos
                                </button>

                                {weekDays.map(day => (
                                    <button
                                        key={day.id}
                                        className={
                                            selectedDay === day.id ? 'selected' : ''
                                        }
                                        onClick={() => setSelectedDay(day.id)}
                                    >
                                        {day.short}
                                    </button>
                                ))}
                            </div>

                            {/* HORARIO POR DÍAS */}

                            {visibleDays.map(day => {
                                const classes = schedules
                                    .filter(item => Number(item.day) === day.id)
                                    .sort((a, b) =>
                                        a.startTime.localeCompare(b.startTime)
                                    );

                                return (
                                    <section
                                        key={day.id}
                                        className="ws-day-section"
                                    >
                                        <div className="ws-day-heading">
                                            <h3>{day.name}</h3>

                                            {day.id === today && (
                                                <span className="ws-today-tag">
                                                    Hoy
                                                </span>
                                            )}

                                            <small>
                                                {classes.length}
                                                {' '}
                                                {classes.length === 1
                                                    ? 'clase'
                                                    : 'clases'}
                                            </small>
                                        </div>

                                        {classes.length === 0 ? (
                                            <div className="ws-empty-day">
                                                <CalendarDays size={18} />
                                                Día libre, sin clases programadas.
                                            </div>
                                        ) : (
                                            <div className="ws-class-list">

                                                {classes.map(item => {
                                                    const course = courses.find(
                                                        course =>
                                                            course.id === item.courseId
                                                    );

                                                    return (
                                                        <motion.article
                                                            key={item.id}
                                                            layout
                                                            className="ws-class-card"
                                                            style={{
                                                                '--class-color':
                                                                    course?.color ||
                                                                    'var(--accent)'
                                                            }}
                                                        >

                                                            <div className="ws-class-time">
                                                                <strong>{formatScheduleTime(item.startTime)}</strong>
                                                                <span />
                                                                <small>{formatScheduleTime(item.endTime)}</small>
                                                            </div>

                                                            <div className="ws-class-info">
                                                                <h4>
                                                                    {course?.name || item.course}
                                                                </h4>

                                                                <div className="ws-class-tags">
                                                                    <span>
                                                                        {item.modality === 'virtual'
                                                                            ? <Monitor size={13} />
                                                                            : <Building2 size={13} />}

                                                                        {item.modality === 'virtual'
                                                                            ? 'Virtual'
                                                                            : 'Presencial'}
                                                                    </span>

                                                                    <span>
                                                                        {item.classType === 'practice'
                                                                            ? 'Práctica'
                                                                            : 'Teoría'}
                                                                    </span>
                                                                </div>

                                                                {course?.teacher && (
                                                                    <p>{course.teacher}</p>
                                                                )}

                                                                {item.room && (
                                                                    <p>
                                                                        <MapPin size={14} />
                                                                        {item.room}
                                                                    </p>
                                                                )}

                                                                {item.reminderEnabled && (
                                                                    <p className="ws-reminder">
                                                                        <Bell size={13} />

                                                                        Avisos:
                                                                        {' '}

                                                                        {(item.reminders || [])
                                                                            .map(value => `${value} min`)
                                                                            .join(', ')}
                                                                    </p>
                                                                )}

                                                                <div
                                                                    className={`ws-reminder-status ${getReminderStatus(item).type
                                                                        }`}
                                                                >
                                                                    <Bell size={12} />

                                                                    <span>
                                                                        {getReminderStatus(item).text}
                                                                    </span>
                                                                </div>
                                                            </div>

                                                            <div className="ws-class-actions">
                                                                <button
                                                                    aria-label="Editar horario"
                                                                    onClick={() => openEdit(item)}
                                                                >
                                                                    <Pencil size={16} />
                                                                </button>

                                                                <button
                                                                    aria-label="Eliminar horario"
                                                                    onClick={() => setDeleting(item)}
                                                                >
                                                                    <Trash2 size={16} />
                                                                </button>
                                                            </div>

                                                        </motion.article>
                                                    );
                                                })}

                                            </div>
                                        )}
                                    </section>
                                );
                            })}

                        </>
                    )}

                    {error && (
                        <p className="uf-error">{error}</p>
                    )}

                    <div className="ws-footer">
                        <GraduationCap size={17} />
                        Organiza tu tiempo, construye tu futuro.
                    </div>

                </motion.div>
            )}

            {/* DETALLES DE LA CLASE */}

            <AnimatePresence>
                {selectedClass && (
                    <motion.div
                        className="uf-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setSelectedClass(null)}
                    >
                        <motion.div
                            className="uf-dialog wsg-detail-dialog"
                            role="dialog"
                            aria-modal="true"
                            aria-label="Detalles de la clase"
                            initial={{ scale: 0.9, y: 15 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.9, y: 15 }}
                            onClick={event => event.stopPropagation()}
                            style={{
                                '--class-color':
                                    courses.find(course =>
                                        Number(course.id) ===
                                        Number(selectedClass.courseId)
                                    )?.color || 'var(--accent)'
                            }}
                        >
                            <div className="wsg-detail-icon">
                                <BookOpen size={30} />
                            </div>

                            <span className="wsg-detail-label">
                                DETALLES DE LA CLASE
                            </span>

                            <h3>{selectedClass.course}</h3>

                            <div className="wsg-detail-info">

                                <div>
                                    <CalendarDays size={20} />
                                    <section>
                                        <small>Día</small>
                                        <strong>
                                            {weekDays.find(day =>
                                                day.id === Number(selectedClass.day)
                                            )?.name}
                                        </strong>
                                    </section>
                                </div>

                                <div>
                                    <Clock size={20} />
                                    <section>
                                        <small>Horario</small>
                                        <strong>
                                            {formatScheduleTime(selectedClass.startTime)}
                                            {' - '}
                                            {formatScheduleTime(selectedClass.endTime)}
                                        </strong>
                                    </section>
                                </div>

                                <div>
                                    <GraduationCap size={20} />
                                    <section>
                                        <small>Docente</small>
                                        <strong>
                                            {courses.find(course =>
                                                Number(course.id) ===
                                                Number(selectedClass.courseId)
                                            )?.teacher || 'No asignado'}
                                        </strong>
                                    </section>
                                </div>

                                <div>
                                    <MapPin size={20} />
                                    <section>
                                        <small>Ubicación</small>
                                        <strong>
                                            {selectedClass.room || 'No especificada'}
                                        </strong>
                                    </section>
                                </div>

                                <div>
                                    <Building2 size={20} />
                                    <section>
                                        <small>Modalidad y tipo</small>
                                        <strong>
                                            {selectedClass.modality === 'virtual'
                                                ? 'Virtual'
                                                : 'Presencial'}
                                            {' · '}
                                            {selectedClass.classType === 'practice'
                                                ? 'Práctica'
                                                : 'Teoría'}
                                        </strong>
                                    </section>
                                </div>

                                <div>
                                    <Bell size={20} />
                                    <section>
                                        <small>Recordatorios</small>
                                        <strong>
                                            {getReminderStatus(selectedClass).text}
                                        </strong>
                                    </section>
                                </div>

                            </div>

                            <div className="wsg-detail-actions">
                                <button
                                    type="button"
                                    onClick={() => {
                                        const item = selectedClass;
                                        setSelectedClass(null);
                                        openEdit(item);
                                    }}
                                >
                                    <Pencil size={17} />
                                    Editar
                                </button>

                                <button
                                    type="button"
                                    className="danger"
                                    onClick={() => {
                                        const item = selectedClass;
                                        setSelectedClass(null);
                                        setDeleting(item);
                                    }}
                                >
                                    <Trash2 size={17} />
                                    Eliminar
                                </button>
                            </div>

                            <button
                                type="button"
                                className="wsg-detail-close"
                                onClick={() => setSelectedClass(null)}
                            >
                                Cerrar
                            </button>

                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* CONFIRMACIÓN DE ELIMINACIÓN */}

            <AnimatePresence>
                {deleting && (
                    <motion.div
                        className="uf-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <motion.div
                            className="uf-dialog ws-delete-dialog"
                            role="dialog"
                            aria-modal="true"
                            aria-label="Eliminar horario"
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                        >
                            <div className="ws-delete-icon">
                                <Trash2 size={28} />
                            </div>

                            <h3>¿Eliminar esta clase?</h3>

                            <p>
                                Se eliminará el horario de
                                «{deleting.course}» de tu semana.
                            </p>

                            <p>
                                El curso y sus demás horarios
                                se conservarán.
                            </p>

                            <div className="uf-dialog-actions">
                                <button
                                    disabled={busy}
                                    onClick={() => setDeleting(null)}
                                >
                                    Cancelar
                                </button>

                                <button
                                    disabled={busy}
                                    onClick={handleDelete}
                                >
                                    {busy ? 'Eliminando...' : 'Eliminar'}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* MENSAJES DE ÉXITO */}

            <AnimatePresence>
                {toast && (
                    <motion.div
                        key={toast}
                        className="success-toast"
                        role="status"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 20 }}
                    >
                        <CheckCircle2 size={21} />
                        <span>{toast}</span>
                    </motion.div>
                )}
            </AnimatePresence>

        </div>
    );
}

import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'motion/react';

import {
    ArrowLeft, Plus, ClipboardList, BookOpen,
    CalendarDays, Clock, CheckCircle2, Pencil,
    Trash2, RotateCcw, Search, Bell, Sparkles
} from 'lucide-react';

import AcademicTaskForm from './AcademicTaskForm';

import {
    academicTaskTypes,
    getAcademicTasksByCycle,
    createAcademicTask,
    updateAcademicTask,
    completeAcademicTask,
    reopenAcademicTask,
    deleteAcademicTask
} from '../services/academicTaskService';

import '../styles/academic-tasks.css';

function formatDate(date) {
    return new Date(`${date}T12:00:00`)
        .toLocaleDateString('es-PE', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
}

function isOverdue(task) {
    if (task.status === 'completed') return false;

    return new Date(
        `${task.dueDate}T${task.dueTime || '23:59'}:00`
    ).getTime() < Date.now();
}

export default function AcademicTasks({
    cycle,
    courses = [],
    onBack,
    backRef,
    searchTarget,
    onSearchHandled
}) {
    const tasks = useLiveQuery(
        () => getAcademicTasksByCycle(cycle.id),
        [cycle.id],
        []
    );

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [filter, setFilter] = useState('all');
    const [typeFilter, setTypeFilter] = useState('all');
    const [courseFilter, setCourseFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (!['academicTask', 'task'].includes(searchTarget?.type)) {
            return;
        }

        const task = tasks.find(
            item => String(item.id) === String(searchTarget.id)
        );

        if (!task) return;

        setEditing(task);
        setShowForm(true);
        setError('');

        onSearchHandled?.();

    }, [searchTarget, tasks, onSearchHandled]);

    const completed = tasks.filter(
        task => task.status === 'completed'
    ).length;

    const pending = tasks.length - completed;
    const overdue = tasks.filter(isOverdue).length;

    const progress = tasks.length
        ? Math.round(completed / tasks.length * 100)
        : 0;

    const visibleTasks = tasks.filter(task => {
        const course = courses.find(
            item => item.id === task.courseId
        );

        const matchesSearch = [
            task.title,
            task.description,
            course?.name
        ].some(value =>
            String(value || '')
                .toLowerCase()
                .includes(search.toLowerCase().trim())
        );

        const matchesStatus =
            filter === 'all' ||
            (filter === 'pending' &&
                task.status !== 'completed') ||
            (filter === 'completed' &&
                task.status === 'completed') ||
            (filter === 'overdue' && isOverdue(task));

        return matchesSearch &&
            matchesStatus &&
            (typeFilter === 'all' ||
                task.type === typeFilter) &&
            (courseFilter === 'all' ||
                task.courseId === Number(courseFilter));
    });

    useEffect(() => {
        if (!toast) return;

        const timer = setTimeout(
            () => setToast(''),
            3500
        );

        return () => clearTimeout(timer);
    }, [toast]);

    useEffect(() => {
        if (!backRef) return;

        backRef.current = () => {
            if (busy) return;

            if (deleting) {
                setDeleting(null);
            } else if (showForm) {
                setShowForm(false);
                setEditing(null);
            } else {
                onBack?.();
            }
        };

        return () => {
            backRef.current = null;
        };
    }, [backRef, onBack, busy, deleting, showForm]);

    function openForm(task = null) {
        setEditing(task);
        setError('');
        setShowForm(true);
    }

    function closeForm() {
        setShowForm(false);
        setEditing(null);
    }

    async function handleSave(data) {
        setBusy(true);

        try {
            if (editing) {
                await updateAcademicTask(editing.id, data);
                setToast('Actividad actualizada.');
            } else {
                await createAcademicTask(data);
                setToast('Actividad añadida a tu agenda.');
            }

            closeForm();
        } finally {
            setBusy(false);
        }
    }

    async function handleToggle(task) {
        if (busy) return;

        setBusy(true);
        setError('');

        try {
            if (task.status === 'completed') {
                await reopenAcademicTask(task.id);
                setToast('Actividad marcada como pendiente.');
            } else {
                await completeAcademicTask(task.id);
                setToast('¡Una meta más cumplida!');
            }
        } catch (error) {
            setError(error.message);
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete() {
        if (!deleting || busy) return;

        setBusy(true);
        setError('');

        try {
            await deleteAcademicTask(deleting.id);
            setDeleting(null);
            setToast('Actividad eliminada.');
        } catch (error) {
            setError(error.message);
            setDeleting(null);
        } finally {
            setBusy(false);
        }
    }

    if (showForm) {
        return (
            <AcademicTaskForm
                cycle={cycle}
                courses={courses}
                initialData={editing}
                onSave={handleSave}
                onCancel={closeForm}
            />
        );
    }

    return (
        <div className="at-page">

            <button
                className="at-back"
                onClick={onBack}
            >
                <ArrowLeft size={19} />
                Volver
            </button>

            <motion.div
                className="at-hero"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
            >
                <ClipboardList
                    className="at-hero-decoration"
                    size={145}
                />

                <span className="at-hero-label">
                    <Sparkles size={14} />
                    ORGANIZA TUS METAS
                </span>

                <h2>Mis actividades</h2>

                <p>
                    Cada tarea completada es un paso
                    más hacia tu futuro.
                </p>

                <small>{cycle.name}</small>

                <div className="at-progress-heading">
                    <span>Progreso académico</span>
                    <strong>{progress}%</strong>
                </div>

                <div className="at-progress-track">
                    <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progress}%` }}
                    />
                </div>
            </motion.div>

            <div className="at-stats">
                <div>
                    <ClipboardList size={22} />
                    <strong>{pending}</strong>
                    <small>Pendientes</small>
                </div>

                <div>
                    <CheckCircle2 size={22} />
                    <strong>{completed}</strong>
                    <small>Completadas</small>
                </div>

                <div>
                    <Clock size={22} />
                    <strong>{overdue}</strong>
                    <small>Vencidas</small>
                </div>
            </div>

            <button
                className="primary-button full-button"
                disabled={!courses.length || busy}
                onClick={() => openForm()}
            >
                <Plus size={20} />
                Nueva actividad
            </button>

            {!courses.length && (
                <p className="form-hint">
                    Registra un curso para comenzar
                    a crear actividades académicas.
                </p>
            )}

            <div className="at-search">
                <Search size={19} />

                <input
                    placeholder="Buscar actividades..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                />
            </div>

            <div className="at-filters">
                {[
                    ['all', 'Todas'],
                    ['pending', 'Pendientes'],
                    ['completed', 'Completadas'],
                    ['overdue', 'Vencidas']
                ].map(([value, label]) => (
                    <button
                        key={value}
                        className={
                            filter === value ? 'active' : ''
                        }
                        onClick={() => setFilter(value)}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <div className="at-select-filters">
                <select
                    value={typeFilter}
                    onChange={e =>
                        setTypeFilter(e.target.value)
                    }
                >
                    <option value="all">Todos los tipos</option>

                    {academicTaskTypes.map(type => (
                        <option key={type.id} value={type.id}>
                            {type.label}
                        </option>
                    ))}
                </select>

                <select
                    value={courseFilter}
                    onChange={e =>
                        setCourseFilter(e.target.value)
                    }
                >
                    <option value="all">Todos los cursos</option>

                    {courses.map(course => (
                        <option key={course.id} value={course.id}>
                            {course.name}
                        </option>
                    ))}
                </select>
            </div>

            {error && (
                <p className="form-error">{error}</p>
            )}

            {visibleTasks.length === 0 ? (
                <div className="at-empty">
                    <ClipboardList size={42} />

                    <h3>No hay actividades</h3>

                    <p>
                        {tasks.length
                            ? 'No encontramos resultados.'
                            : 'Organiza tus próximas entregas y exámenes.'}
                    </p>
                </div>
            ) : (
                <div className="at-list">
                    <AnimatePresence>
                        {visibleTasks.map(task => {
                            const type = academicTaskTypes.find(
                                item => item.id === task.type
                            );

                            const course = courses.find(
                                item => item.id === task.courseId
                            );

                            const done =
                                task.status === 'completed';

                            return (
                                <motion.article
                                    key={task.id}
                                    layout
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    className={`at-card ${done ? 'completed' : ''
                                        }`}
                                    style={{
                                        '--task-color':
                                            type?.color || 'var(--accent)'
                                    }}
                                >
                                    <div className="at-card-top">
                                        <span className="at-type-tag">
                                            {type?.label || 'Actividad'}
                                        </span>

                                        <span className={`at-status ${done
                                            ? 'done'
                                            : isOverdue(task)
                                                ? 'overdue'
                                                : ''
                                            }`}>
                                            {done
                                                ? 'Completada'
                                                : isOverdue(task)
                                                    ? 'Vencida'
                                                    : 'Pendiente'}
                                        </span>
                                    </div>

                                    <h3>{task.title}</h3>

                                    <div className="at-course-name">
                                        <BookOpen size={15} />
                                        {course?.name || 'Curso'}
                                    </div>

                                    {task.description && (
                                        <p className="at-description">
                                            {task.description}
                                        </p>
                                    )}

                                    <div className="at-card-info">
                                        <span>
                                            <CalendarDays size={15} />
                                            {formatDate(task.dueDate)}
                                        </span>

                                        <span>
                                            <Clock size={15} />
                                            {task.dueTime || 'Todo el día'}
                                        </span>

                                        <span>
                                            <Bell size={15} />
                                            {task.reminders?.length || 0}
                                        </span>
                                    </div>

                                    <div className="at-linked">
                                        <CalendarDays size={14} />
                                        Vinculada con mi agenda
                                    </div>

                                    <div className="at-card-actions">
                                        <button
                                            className="at-complete-button"
                                            disabled={busy}
                                            onClick={() => handleToggle(task)}
                                        >
                                            {done
                                                ? <RotateCcw size={17} />
                                                : <CheckCircle2 size={17} />}

                                            {done ? 'Reabrir' : 'Completar'}
                                        </button>

                                        <button
                                            aria-label="Editar actividad"
                                            disabled={busy}
                                            onClick={() => openForm(task)}
                                        >
                                            <Pencil size={18} />
                                        </button>

                                        <button
                                            className="at-delete-button"
                                            aria-label="Eliminar actividad"
                                            disabled={busy}
                                            onClick={() => setDeleting(task)}
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                </motion.article>
                            );
                        })}
                    </AnimatePresence>
                </div>
            )}

            <AnimatePresence>
                {deleting && (
                    <motion.div
                        className="uf-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <motion.div
                            className="uf-dialog"
                            role="dialog"
                            aria-modal="true"
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                        >
                            <div className="uf-dialog-icon uni-danger-icon">
                                <Trash2 size={30} />
                            </div>

                            <h3>¿Eliminar actividad?</h3>

                            <p>
                                Se eliminará «{deleting.title}»
                                de tus estudios y de tu agenda,
                                junto con sus recordatorios.
                            </p>

                            <div className="uf-dialog-actions">
                                <button
                                    disabled={busy}
                                    onClick={() => setDeleting(null)}
                                >
                                    Cancelar
                                </button>

                                <button
                                    className="uni-confirm-delete"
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

            <AnimatePresence>
                {toast && (
                    <motion.div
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

import { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'motion/react';

import {
    GraduationCap, BookOpen, CalendarDays,
    Plus, Pencil, CheckCircle2, Clock,
    UserRound, Layers, Sparkles, X, Trash2, ClipboardList
} from 'lucide-react';

import CycleForm from './CycleForm';
import CourseForm from './CourseForm';
import WeeklySchedule from './WeeklySchedule';
import ScheduleImport from './ScheduleImport';
import AcademicTasks from './AcademicTasks';

import {
    getCycles,
    getCourses,
    getTodayClasses,
    createCycle,
    updateCycle,
    activateCycle,
    createCourse,
    updateCourse,
    deleteCycle,
    deleteCourse
} from '../services/universityService';

import { formatScheduleTime } from '../services/scheduleService';
import {
    syncAllScheduleNotifications
} from '../services/scheduleNotificationService';

import db from '../services/database';

import '../styles/university.css';

function formatDate(date) {
    if (!date) return 'Sin fecha';

    return new Date(`${date}T12:00:00`)
        .toLocaleDateString('es-PE', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
}

export default function University({
    backRef,
    onBack,
    onNavigationLock,
    searchTarget,
    onSearchHandled
}) {
    const cycles = useLiveQuery(getCycles, [], []);
    const courses = useLiveQuery(getCourses, [], []);

    const [clock, setClock] = useState(Date.now());

    const todayClasses = useLiveQuery(
        getTodayClasses,
        [clock],
        []
    );

    const [selectedCycleId, setSelectedCycleId] =
        useState(null);

    const [form, setForm] = useState(null);
    const [showSchedule, setShowSchedule] = useState(false);
    const [showImport, setShowImport] = useState(false);
    const [showTasks, setShowTasks] = useState(false);
    const tasksBackRef = useRef(null);
    const importBackRef = useRef(null);
    const scheduleBackRef = useRef(null);
    const [editing, setEditing] = useState(null);
    const [activating, setActivating] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useState('');
    const [error, setError] = useState('');

    const [childSearchTarget, setChildSearchTarget] = useState(null);

    useEffect(() => {
        if (!searchTarget) return;

        let cancelled = false;

        async function openSearchResult() {
            const { type, id } = searchTarget;
            if(type==='jkAcademicImport'){
                setShowSchedule(false);setShowTasks(false);setForm(null);setEditing(null);setShowImport(true);onSearchHandled?.();return;
            }

            const tables = {
                cycle: db.cycles,
                course: db.courses,
                schedule: db.schedules,
                academicTask: db.academicTasks,
                task: db.academicTasks
            };

            const table = tables[type];

            if (!table) return;

            try {
                const item = await table.get(Number(id));

                if (cancelled) return;

                if (!item) {
                    setError('No se encontró el registro.');
                    onSearchHandled?.();
                    return;
                }

                const cycleId = type === 'cycle'
                    ? item.id
                    : item.cycleId;

                const cycle = await db.cycles.get(
                    Number(cycleId)
                );

                if (cancelled) return;

                if (!cycle) {
                    setError('No se encontró el ciclo académico.');
                    onSearchHandled?.();
                    return;
                }

                if (cycle.archivedAt) {
                    setError(
                        'Este registro pertenece a un ciclo archivado. Puedes restaurarlo desde Almacenamiento.'
                    );

                    onSearchHandled?.();
                    return;
                }

                setSelectedCycleId(cycle.id);

                setShowSchedule(false);
                setShowTasks(false);
                setShowImport(false);
                setForm(null);
                setEditing(null);
                setChildSearchTarget(null);

                if (type === 'course') {
                    setEditing(item);
                    setForm('course');
                }

                if (type === 'schedule') {
                    setChildSearchTarget(searchTarget);
                    setShowSchedule(true);
                }

                if (type === 'academicTask' || type === 'task') {
                    setChildSearchTarget(searchTarget);
                    setShowTasks(true);
                }

                onSearchHandled?.();

            } catch (error) {
                if (!cancelled) {
                    setError(error.message);
                    onSearchHandled?.();
                }
            }
        }

        openSearchResult();

        return () => {
            cancelled = true;
        };

    }, [searchTarget, onSearchHandled]);

    const activeCycle = cycles.find(
        cycle => cycle.active === true
    );

    const selectedCycle =
        cycles.find(cycle => cycle.id === selectedCycleId)
        || activeCycle
        || cycles[0];

    const selectedCourses = courses.filter(
        course => course.cycleId === selectedCycle?.id
    );

    const totalCredits = selectedCourses.reduce(
        (total, course) =>
            total + (Number(course.credits) || 0),
        0
    );

    useEffect(() => {
        const timer = setInterval(
            () => setClock(Date.now()),
            60000
        );

        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        if (!toast) return;

        const timer = setTimeout(
            () => setToast(''),
            3500
        );

        return () => clearTimeout(timer);
    }, [toast]);

    function openForm(type, item = null) {
        setEditing(item);
        setError('');
        setForm(type);
    }

    function closeForm() {
        setForm(null);
        setEditing(null);
    }

    async function handleSaveCycle(data) {
        if (editing) {
            await updateCycle(editing.id, data);
            setSelectedCycleId(editing.id);
            setToast('Ciclo actualizado correctamente.');
        } else {
            const id = await createCycle(data);
            setSelectedCycleId(id);
            setToast('Ciclo creado correctamente.');
        }

        try {
            await syncAllScheduleNotifications();
        } catch (error) {
            console.error(
                'Error al sincronizar recordatorios:', error
            );
        }

        closeForm();
    }

    async function handleSaveCourse(data) {
        if (editing) {
            await updateCourse(editing.id, data);
            setToast('Curso actualizado correctamente.');
        } else {
            await createCourse(data);
            setToast('Curso registrado correctamente.');
        }

        closeForm();
    }

    async function handleDelete() {
        if (!deleting || busy) return;

        setBusy(true);
        setError('');

        try {
            let deletionResult;

            if (deleting.type === 'cycle') {
                deletionResult = await deleteCycle(deleting.item.id);

                if (selectedCycleId === deleting.item.id) {
                    setSelectedCycleId(null);
                }
            } else {
                deletionResult = await deleteCourse(deleting.item.id);
            }

            setDeleting(null);

            let notificationWarning =
                deletionResult.notificationErrors > 0;

            try {
                const results = await syncAllScheduleNotifications();

                if (results.some(item => item.status === 'error')) {
                    notificationWarning = true;
                }
            } catch (notificationError) {
                console.error(notificationError);
                notificationWarning = true;
            }

            if (notificationWarning) {
                setError(
                    'Registro eliminado, pero algunos recordatorios no pudieron actualizarse o cancelarse.'
                );
            }

            setToast(
                deleting.type === 'cycle'
                    ? 'Ciclo eliminado correctamente.'
                    : 'Curso eliminado correctamente.'
            );

        } catch (error) {
            setError(error.message);
            setDeleting(null);
        } finally {
            setBusy(false);
        }
    }

    async function handleActivateCycle() {
        if (!activating || busy) return;

        setBusy(true);
        setError('');

        try {
            await activateCycle(activating.id);

            try {
                await syncAllScheduleNotifications();
            } catch (error) {
                console.error(
                    'Error al sincronizar recordatorios:', error
                );
            }

            setSelectedCycleId(activating.id);
            setActivating(null);
            setToast('Ciclo activado correctamente.');

        } catch (error) {
            setError(error.message);
            setActivating(null);
        } finally {
            setBusy(false);
        }
    }

    useEffect(() => {
        if (!backRef) return;

        backRef.current = () => {
            if (showTasks) {
                tasksBackRef.current?.();
                return;
            }

            if (showImport) {
                importBackRef.current?.();
                return;
            }

            if (showSchedule) {
                scheduleBackRef.current?.();
                return;
            }

            if (form) {
                setForm(null);
                setEditing(null);
                setError('');
                return;
            }

            onBack?.();
        };

        return () => {
            backRef.current = null;
        };

    }, [backRef, onBack, showImport, showSchedule, showTasks, form]);

    if (showTasks && selectedCycle) {
        return (
            <AcademicTasks
                searchTarget={childSearchTarget}
                onSearchHandled={() => setChildSearchTarget(null)}
                cycle={selectedCycle}
                courses={selectedCourses}
                backRef={tasksBackRef}
                onBack={() => setShowTasks(false)}
            />
        );
    }

    if (showImport) {
        return (
            <ScheduleImport
                cycles={cycles}
                selectedCycle={selectedCycle}
                backRef={importBackRef}
                onNavigationLock={onNavigationLock}
                onBack={() => setShowImport(false)}
            />
        );
    }

    if (showSchedule && selectedCycle) {
        return (
            <WeeklySchedule
                cycle={selectedCycle}
                courses={selectedCourses}
                backRef={scheduleBackRef}
                onBack={() => setShowSchedule(false)}
            />
        );
    }

    return (
        <div className="university-page">

            {form === 'cycle' ? (
                <CycleForm
                    initialData={editing}
                    onSave={handleSaveCycle}
                    onCancel={closeForm}
                />
            ) : form === 'course' ? (
                <CourseForm
                    cycle={selectedCycle}
                    initialData={editing}
                    onSave={handleSaveCourse}
                    onCancel={closeForm}
                />
            ) : (
                <motion.div
                    className="uni-dashboard"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                >

                    {/* PRESENTACIÓN */}

                    <div className="uni-hero">
                        <GraduationCap
                            className="uni-hero-decoration"
                            size={150}
                        />

                        <div className="uni-hero-label">
                            <Sparkles size={14} />
                            MI VIDA ACADÉMICA
                        </div>

                        <h2>Construye tu futuro.</h2>

                        <p>
                            Organiza tus estudios, administra tus
                            cursos y alcanza nuevas metas.
                        </p>

                        <div className="uni-hero-status">
                            <span />
                            {activeCycle
                                ? `Ciclo activo: ${activeCycle.name}`
                                : 'Sin ciclo activo'}
                        </div>
                    </div>

                    {/* ESTADÍSTICAS */}

                    <div className="uni-stats">
                        <div className="uni-stat">
                            <Layers size={20} />
                            <strong>{cycles.length}</strong>
                            <small>Ciclos</small>
                        </div>

                        <div className="uni-stat">
                            <BookOpen size={20} />
                            <strong>{selectedCourses.length}</strong>
                            <small>Cursos</small>
                        </div>

                        <div className="uni-stat">
                            <GraduationCap size={20} />
                            <strong>{totalCredits}</strong>
                            <small>Créditos</small>
                        </div>
                    </div>

                    {/* CICLOS ACADÉMICOS */}

                    <div className="uni-section-heading">
                        <div>
                            <h3>Mis ciclos académicos</h3>
                            <p>Organiza cada etapa de tus estudios.</p>
                        </div>

                        <button
                            className="uni-add-button"
                            onClick={() => openForm('cycle')}
                        >
                            <Plus size={19} />
                            Nuevo
                        </button>
                    </div>

                    {cycles.length === 0 ? (
                        <div className="uni-empty">
                            <GraduationCap size={40} />

                            <h3>Comienza una nueva etapa</h3>

                            <p>
                                Crea tu primer ciclo académico
                                para registrar tus cursos.
                            </p>

                            <button onClick={() => openForm('cycle')}>
                                Crear mi primer ciclo
                            </button>
                        </div>
                    ) : (
                        <div className="uni-cycle-list">
                            {cycles.map(cycle => (
                                <motion.article
                                    key={cycle.id}
                                    layout
                                    className={`uni-cycle-card ${selectedCycle?.id === cycle.id
                                        ? 'selected'
                                        : ''
                                        }`}
                                >
                                    <button
                                        className="uni-cycle-main"
                                        onClick={() =>
                                            setSelectedCycleId(cycle.id)
                                        }
                                        aria-pressed={
                                            selectedCycle?.id === cycle.id
                                        }
                                    >
                                        <div className="uni-cycle-icon">
                                            <GraduationCap size={25} />
                                        </div>

                                        <div className="uni-cycle-info">
                                            <h4>{cycle.name}</h4>

                                            <p>
                                                {formatDate(cycle.startDate)}
                                                {' – '}
                                                {formatDate(cycle.endDate)}
                                            </p>

                                            {cycle.active && (
                                                <span className="uni-active-tag">
                                                    <CheckCircle2 size={12} />
                                                    Ciclo activo
                                                </span>
                                            )}
                                        </div>
                                    </button>

                                    <div className="uni-cycle-actions">

                                        <button
                                            type="button"
                                            className="uni-delete-button"
                                            aria-label="Eliminar ciclo"
                                            onClick={() =>
                                                setDeleting({
                                                    type: 'cycle',
                                                    item: cycle
                                                })
                                            }
                                        >
                                            <Trash2 size={17} />
                                        </button>

                                        <button
                                            aria-label="Editar ciclo"
                                            onClick={() =>
                                                openForm('cycle', cycle)
                                            }
                                        >
                                            <Pencil size={17} />
                                        </button>

                                        {!cycle.active && (
                                            <button
                                                aria-label="Activar ciclo"
                                                onClick={() =>
                                                    setActivating(cycle)
                                                }
                                            >
                                                <CheckCircle2 size={18} />
                                            </button>
                                        )}
                                    </div>
                                </motion.article>
                            ))}
                        </div>
                    )}

                    {/* CURSOS */}

                    {selectedCycle && (
                        <>
                            <div className="uni-section-heading">
                                <div>
                                    <h3>Mis cursos</h3>
                                    <p>{selectedCycle.name}</p>
                                </div>

                                <button
                                    className="uni-add-button"
                                    onClick={() => openForm('course')}
                                >
                                    <Plus size={19} />
                                    Nuevo
                                </button>
                            </div>

                            {selectedCourses.length === 0 ? (
                                <div className="uni-empty">
                                    <BookOpen size={38} />

                                    <h3>Tus cursos comienzan aquí</h3>

                                    <p>
                                        Registra las asignaturas
                                        de este ciclo académico.
                                    </p>

                                    <button
                                        onClick={() => openForm('course')}
                                    >
                                        Registrar curso
                                    </button>
                                </div>
                            ) : (
                                <div className="uni-course-list">
                                    {selectedCourses.map(course => (
                                        <motion.article
                                            key={course.id}
                                            layout
                                            className="uni-course-card"
                                            style={{
                                                '--course-color':
                                                    course.color || 'var(--accent)'
                                            }}
                                        >
                                            <div className="uni-course-icon">
                                                <BookOpen size={25} />
                                            </div>

                                            <div className="uni-course-info">
                                                <h4>{course.name}</h4>

                                                <p>
                                                    <UserRound size={13} />

                                                    {course.teacher ||
                                                        'Docente no asignado'}
                                                </p>

                                                {course.credits != null && (
                                                    <span className="uni-credit-tag">
                                                        {course.credits} créditos
                                                    </span>
                                                )}

                                                {course.description && (
                                                    <p className="uni-course-description">
                                                        {course.description}
                                                    </p>
                                                )}
                                            </div>

                                            <button
                                                className="uni-edit-course"
                                                aria-label="Editar curso"
                                                onClick={() =>
                                                    openForm('course', course)
                                                }
                                            >
                                                <Pencil size={17} />
                                            </button>

                                            <button
                                                type="button"
                                                className="uni-edit-course uni-delete-button"
                                                aria-label="Eliminar curso"
                                                onClick={() =>
                                                    setDeleting({
                                                        type: 'course',
                                                        item: course
                                                    })
                                                }
                                            >
                                                <Trash2 size={17} />
                                            </button>
                                        </motion.article>
                                    ))}
                                </div>
                            )}
                        </>
                    )}

                    {selectedCycle && (
                        <motion.button
                            className="uni-schedule-access"
                            whileTap={{ scale: 0.97 }}
                            onClick={() => setShowSchedule(true)}
                        >
                            <div className="uni-schedule-icon">
                                <CalendarDays size={28} />
                            </div>

                            <div className="uni-schedule-info">
                                <h3>Mi horario semanal</h3>

                                <p>
                                    Consulta y administra tus clases.
                                </p>

                                <small>{selectedCycle.name}</small>
                            </div>

                            <span className="uni-schedule-arrow">
                                →
                            </span>
                        </motion.button>
                    )}

                    <button
                        type="button"
                        className="primary-button full-button"
                        onClick={() => setShowImport(true)}
                    >
                        <CalendarDays size={19} />
                        Importar horario PDF
                    </button>


                    {selectedCycle && (
                        <motion.button
                            className="uni-schedule-access"
                            whileTap={{ scale: 0.97 }}
                            onClick={() => setShowTasks(true)}
                        >
                            <div className="uni-schedule-icon">
                                <ClipboardList size={28} />
                            </div>

                            <div className="uni-schedule-info">
                                <h3>Mis actividades académicas</h3>

                                <p>
                                    Organiza tus tareas, trabajos,
                                    proyectos y exámenes.
                                </p>

                                <small>{selectedCycle.name}</small>
                            </div>

                            <span className="uni-schedule-arrow">
                                →
                            </span>
                        </motion.button>
                    )}


                    {/* CLASES DE HOY */}

                    <div className="uni-section-heading">
                        <div>
                            <h3>Clases de hoy</h3>
                            <p>Tu jornada académica.</p>
                        </div>

                        <CalendarDays size={23} />
                    </div>

                    {todayClasses.length === 0 ? (
                        <div className="uni-today-empty">
                            <Clock size={26} />

                            <div>
                                <h4>No tienes clases programadas hoy</h4>

                                <p>
                                    Tus horarios aparecerán aquí
                                    cuando los registres.
                                </p>
                            </div>
                        </div>
                    ) : (
                        <div className="uni-today-list">
                            {todayClasses.map(item => (
                                <div
                                    key={item.id}
                                    className="uni-today-empty"
                                >
                                    <Clock size={24} />

                                    <div>
                                        <h4>{item.course}</h4>

                                        <p>
                                            {formatScheduleTime(item.startTime)} – {formatScheduleTime(item.endTime)}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="uni-footer">
                        <Sparkles size={15} />
                        Cada pequeño esfuerzo construye tu futuro.
                    </div>

                    {error && (
                        <p className="uf-error">{error}</p>
                    )}

                </motion.div>
            )}

            {/* CONFIRMAR ACTIVACIÓN */}

            <AnimatePresence>
                {activating && (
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
                            aria-label="Activar ciclo"
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                        >
                            <div className="uf-dialog-icon">
                                <GraduationCap size={30} />
                            </div>

                            <h3>¿Activar este ciclo?</h3>

                            <p>
                                «{activating.name}» será tu ciclo activo.
                                Los demás conservarán su información.
                            </p>

                            <div className="uf-dialog-actions">
                                <button
                                    disabled={busy}
                                    onClick={() => setActivating(null)}
                                >
                                    Cancelar
                                </button>

                                <button
                                    disabled={busy}
                                    onClick={handleActivateCycle}
                                >
                                    {busy ? 'Activando...' : 'Confirmar'}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* CONFIRMAR ELIMINACIÓN */}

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
                            aria-label="Confirmar eliminación"
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0.9 }}
                        >
                            <div className="uf-dialog-icon uni-danger-icon">
                                <Trash2 size={30} />
                            </div>

                            <h3>
                                {deleting.type === 'cycle'
                                    ? '¿Eliminar este ciclo?'
                                    : '¿Eliminar este curso?'}
                            </h3>

                            <p>
                                Se eliminará permanentemente
                                «{deleting.item.name}».
                            </p>

                            <p>
                                {deleting.type === 'cycle'
                                    ? 'También se eliminarán sus cursos, horarios, actividades académicas, eventos vinculados a la agenda y recordatorios.'
                                    : 'También se eliminarán sus horarios, actividades académicas, eventos vinculados a la agenda y recordatorios.'}
                            </p>

                            <p className="uni-delete-warning">
                                Esta acción no se puede deshacer.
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

            {/* MENSAJES DE CONFIRMACIÓN */}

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
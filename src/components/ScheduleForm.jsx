import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

import {
    CalendarDays, Clock, MapPin, Monitor,
    Building2, BookOpen, FlaskConical,
    X, Save, Bell, GraduationCap
} from 'lucide-react';

import {
    weekDays,
    formatScheduleTime
} from '../services/scheduleService';

import '../styles/university.css';
import '../styles/weekly-schedule.css';

const reminderOptions = [
    { value: 5, label: '5 min' },
    { value: 15, label: '15 min' },
    { value: 30, label: '30 min' },
    { value: 60, label: '1 hora' },
    { value: 120, label: '2 horas' }
];

export default function ScheduleForm({
    cycle,
    courses = [],
    initialData,
    onSave,
    onCancel
}) {
    const [courseId, setCourseId] = useState(
        initialData?.courseId || courses[0]?.id || ''
    );

    const [day, setDay] = useState(
        initialData?.day ?? 1
    );

    const [startTime, setStartTime] = useState(
        initialData?.startTime || ''
    );

    const [endTime, setEndTime] = useState(
        initialData?.endTime || ''
    );

    const [room, setRoom] = useState(
        initialData?.room || ''
    );

    const [modality, setModality] = useState(
        initialData?.modality || 'presential'
    );

    const [classType, setClassType] = useState(
        initialData?.classType || 'theory'
    );

    const [reminderEnabled, setReminderEnabled] = useState(
        initialData?.reminderEnabled ?? true
    );

    const [reminders, setReminders] = useState(
        initialData?.reminders || [15]
    );

    const [confirming, setConfirming] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const selectedCourse = courses.find(
        course => course.id === Number(courseId)
    );

    const selectedDay = weekDays.find(
        item => item.id === Number(day)
    );

    function toggleReminder(value) {
        setReminders(previous =>
            previous.includes(value)
                ? previous.filter(item => item !== value)
                : [...previous, value].sort((a, b) => a - b)
        );
    }

    function handleSubmit(event) {
        event.preventDefault();
        setError('');

        if (!selectedCourse) {
            setError('Selecciona un curso.');
            return;
        }

        if (!startTime || !endTime) {
            setError('Selecciona las horas de inicio y fin.');
            return;
        }

        if (endTime <= startTime) {
            setError(
                'La hora final debe ser posterior a la inicial.'
            );
            return;
        }

        if (reminderEnabled && reminders.length === 0) {
            setError('Selecciona al menos un recordatorio.');
            return;
        }

        setConfirming(true);
    }

    async function confirmSave() {
        if (saving) return;

        setSaving(true);
        setError('');

        try {
            await onSave({
                courseId: Number(courseId),
                day: Number(day),
                startTime,
                endTime,
                room: room.trim(),
                modality,
                classType,
                reminderEnabled,
                reminders
            });

            setConfirming(false);
        } catch (error) {
            setError(
                error.message || 'No se pudo guardar el horario.'
            );

            setConfirming(false);
        } finally {
            setSaving(false);
        }
    }

    return (
        <motion.div
            className="university-form"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
                '--uni-color':
                    selectedCourse?.color || 'var(--accent)'
            }}
        >
            <div className="uf-heading">
                <div className="uf-heading-icon">
                    <CalendarDays size={27} />
                </div>

                <div>
                    <h2>
                        {initialData ? 'Editar horario' : 'Nuevo horario'}
                    </h2>

                    <p>Organiza tus clases semanales.</p>
                </div>

                <button
                    type="button"
                    className="uf-close"
                    onClick={onCancel}
                    aria-label="Cerrar formulario"
                >
                    <X size={22} />
                </button>
            </div>

            <div className="uf-cycle-reference">
                <GraduationCap size={23} />

                <div>
                    <small>CICLO ACADÉMICO</small>
                    <strong>{cycle?.name || 'Sin ciclo'}</strong>
                </div>
            </div>

            <form onSubmit={handleSubmit}>

                <label className="uf-label" htmlFor="schedule-course">
                    Curso
                </label>

                <select
                    id="schedule-course"
                    value={courseId}
                    onChange={event => setCourseId(event.target.value)}
                >
                    <option value="">Seleccionar curso</option>

                    {courses.map(course => (
                        <option key={course.id} value={course.id}>
                            {course.name}
                        </option>
                    ))}
                </select>

                <div className="uf-label">Día de la semana</div>

                <div className="sf-days">
                    {weekDays.map(item => (
                        <button
                            key={item.id}
                            type="button"
                            aria-label={item.name}
                            aria-pressed={Number(day) === item.id}
                            className={
                                Number(day) === item.id ? 'selected' : ''
                            }
                            onClick={() => setDay(item.id)}
                        >
                            {item.short}
                        </button>
                    ))}
                </div>

                <div className="uf-date-grid">
                    <div className="uf-field">
                        <label htmlFor="schedule-start">
                            <Clock size={16} />
                            Hora de inicio
                        </label>

                        <input
                            id="schedule-start"
                            type="time"
                            value={startTime}
                            onChange={event =>
                                setStartTime(event.target.value)
                            }
                        />
                    </div>

                    <div className="uf-field">
                        <label htmlFor="schedule-end">
                            <Clock size={16} />
                            Hora de finalización
                        </label>

                        <input
                            id="schedule-end"
                            type="time"
                            value={endTime}
                            onChange={event =>
                                setEndTime(event.target.value)
                            }
                        />
                    </div>
                </div>

                <div className="uf-label">Modalidad</div>

                <div className="sf-option-grid">
                    <button
                        type="button"
                        aria-pressed={modality === 'presential'}
                        className={
                            modality === 'presential' ? 'selected' : ''
                        }
                        onClick={() => setModality('presential')}
                    >
                        <Building2 size={23} />
                        Presencial
                    </button>

                    <button
                        type="button"
                        aria-pressed={modality === 'virtual'}
                        className={
                            modality === 'virtual' ? 'selected' : ''
                        }
                        onClick={() => setModality('virtual')}
                    >
                        <Monitor size={23} />
                        Virtual
                    </button>
                </div>

                <div className="uf-label">Tipo de clase</div>

                <div className="sf-option-grid">
                    <button
                        type="button"
                        aria-pressed={classType === 'theory'}
                        className={
                            classType === 'theory' ? 'selected' : ''
                        }
                        onClick={() => setClassType('theory')}
                    >
                        <BookOpen size={23} />
                        Teoría
                    </button>

                    <button
                        type="button"
                        aria-pressed={classType === 'practice'}
                        className={
                            classType === 'practice' ? 'selected' : ''
                        }
                        onClick={() => setClassType('practice')}
                    >
                        <FlaskConical size={23} />
                        Práctica / Laboratorio
                    </button>
                </div>

                <label
                    className="uf-label uf-icon-label"
                    htmlFor="schedule-room"
                >
                    <MapPin size={16} />

                    {modality === 'virtual'
                        ? 'Enlace o plataforma (opcional)'
                        : 'Aula o salón (opcional)'}
                </label>

                <input
                    id="schedule-room"
                    value={room}
                    onChange={event => setRoom(event.target.value)}
                    placeholder={
                        modality === 'virtual'
                            ? 'Ej. Zoom, Meet, Teams...'
                            : 'Ej. Aula A-305'
                    }
                />

                <div className="uf-option">
                    <div className="uf-option-icon">
                        <Bell size={22} />
                    </div>

                    <div className="uf-option-info">
                        <h3>Recordatorios de clase</h3>

                        <p>
                            Configura avisos antes de cada clase.
                        </p>
                    </div>

                    <button
                        type="button"
                        role="switch"
                        aria-label="Recordatorios de clase"
                        aria-checked={reminderEnabled}
                        className={`uf-switch ${reminderEnabled ? 'active' : ''
                            }`}
                        onClick={() =>
                            setReminderEnabled(previous => !previous)
                        }
                    >
                        <span />
                    </button>
                </div>

                <AnimatePresence>
                    {reminderEnabled && (
                        <motion.div
                            className="sf-reminder-panel"
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                        >
                            <p>¿Con cuánto tiempo de anticipación?</p>

                            <div className="sf-reminder-options">
                                {reminderOptions.map(option => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        aria-pressed={
                                            reminders.includes(option.value)
                                        }
                                        className={
                                            reminders.includes(option.value)
                                                ? 'selected'
                                                : ''
                                        }
                                        onClick={() =>
                                            toggleReminder(option.value)
                                        }
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>

                            <small>
                                Recibirás notificaciones antes de cada clase
                                durante el ciclo académico activo.
                                Los avisos requieren permisos de notificación
                                en tu dispositivo móvil.
                            </small>
                        </motion.div>
                    )}
                </AnimatePresence>

                <div className="uf-course-preview">
                    <small>VISTA PREVIA DE LA CLASE</small>

                    <div className="uf-course-preview-content">
                        <div className="uf-course-preview-icon">
                            <CalendarDays size={25} />
                        </div>

                        <div>
                            <h3>
                                {selectedCourse?.name || 'Selecciona un curso'}
                            </h3>

                            <p>
                                {selectedDay?.name} ·
                                {' '}
                                {formatScheduleTime(startTime)}
                                {' – '}
                                {formatScheduleTime(endTime)}
                            </p>

                            <span>
                                {modality === 'virtual'
                                    ? 'Virtual'
                                    : 'Presencial'}
                                {' · '}
                                {classType === 'theory'
                                    ? 'Teoría'
                                    : 'Práctica'}
                            </span>
                        </div>
                    </div>
                </div>

                {error && (
                    <p className="uf-error">{error}</p>
                )}

                <button type="submit" className="uf-save">
                    <Save size={19} />

                    {initialData
                        ? 'Guardar cambios'
                        : 'Guardar horario'}
                </button>
            </form>

            <AnimatePresence>
                {confirming && (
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
                            aria-label="Confirmar horario"
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                        >
                            <div className="uf-dialog-icon">
                                <CalendarDays size={30} />
                            </div>

                            <h3>
                                {initialData
                                    ? '¿Guardar los cambios?'
                                    : '¿Registrar esta clase?'}
                            </h3>

                            <p>{selectedCourse?.name}</p>

                            <p>
                                {selectedDay?.name}
                                {' · '}
                                {formatScheduleTime(startTime)} – {formatScheduleTime(endTime)}
                            </p>

                            <div className="uf-dialog-actions">
                                <button
                                    disabled={saving}
                                    onClick={() => setConfirming(false)}
                                >
                                    Cancelar
                                </button>

                                <button
                                    disabled={saving}
                                    onClick={confirmSave}
                                >
                                    {saving ? 'Guardando...' : 'Confirmar'}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
}
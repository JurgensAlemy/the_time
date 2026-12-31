import { uiT } from "../services/i18n";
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
    { value: 60, label: uiT('1 hora') },
    { value: 120, label: uiT('2 horas') }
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
            setError(uiT('Selecciona un curso.'));
            return;
        }

        if (!startTime || !endTime) {
            setError(uiT('Selecciona las horas de inicio y fin.'));
            return;
        }

        if (endTime <= startTime) {
            setError(
                uiT('La hora final debe ser posterior a la inicial.')
            );
            return;
        }

        if (reminderEnabled && reminders.length === 0) {
            setError(uiT('Selecciona al menos un recordatorio.'));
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
                error.message || uiT('No se pudo guardar el horario.')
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
                        {initialData ? uiT('Editar horario') : uiT('Nuevo horario')}
                    </h2>

                    <p>{uiT("Organiza tus clases semanales.")}</p>
                </div>

                <button
                    type="button"
                    className="uf-close"
                    onClick={onCancel}
                    aria-label={uiT("Cerrar formulario")}
                >
                    <X size={22} />
                </button>
            </div>

            <div className="uf-cycle-reference">
                <GraduationCap size={23} />

                <div>
                    <small>{uiT("CICLO ACADÉMICO")}</small>
                    <strong>{cycle?.name || uiT('Sin ciclo')}</strong>
                </div>
            </div>

            <form onSubmit={handleSubmit}>

                <label className="uf-label" htmlFor="schedule-course">{uiT("Curso")}</label>

                <select
                    id="schedule-course"
                    value={courseId}
                    onChange={event => setCourseId(event.target.value)}
                >
                    <option value="">{uiT("Seleccionar curso")}</option>

                    {courses.map(course => (
                        <option key={course.id} value={course.id}>
                            {course.name}
                        </option>
                    ))}
                </select>

                <div className="uf-label">{uiT("Día de la semana")}</div>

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
                            <Clock size={16} />{uiT("Hora de inicio")}</label>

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
                            <Clock size={16} />{uiT("Hora de finalización")}</label>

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

                <div className="uf-label">{uiT("Modalidad")}</div>

                <div className="sf-option-grid">
                    <button
                        type="button"
                        aria-pressed={modality === 'presential'}
                        className={
                            modality === 'presential' ? 'selected' : ''
                        }
                        onClick={() => setModality('presential')}
                    >
                        <Building2 size={23} />{uiT("Presencial")}</button>

                    <button
                        type="button"
                        aria-pressed={modality === 'virtual'}
                        className={
                            modality === 'virtual' ? 'selected' : ''
                        }
                        onClick={() => setModality('virtual')}
                    >
                        <Monitor size={23} />{uiT("Virtual")}</button>
                </div>

                <div className="uf-label">{uiT("Tipo de clase")}</div>

                <div className="sf-option-grid">
                    <button
                        type="button"
                        aria-pressed={classType === 'theory'}
                        className={
                            classType === 'theory' ? 'selected' : ''
                        }
                        onClick={() => setClassType('theory')}
                    >
                        <BookOpen size={23} />{uiT("Teoría")}</button>

                    <button
                        type="button"
                        aria-pressed={classType === 'practice'}
                        className={
                            classType === 'practice' ? 'selected' : ''
                        }
                        onClick={() => setClassType('practice')}
                    >
                        <FlaskConical size={23} />{uiT("Práctica / Laboratorio")}</button>
                </div>

                <label
                    className="uf-label uf-icon-label"
                    htmlFor="schedule-room"
                >
                    <MapPin size={16} />

                    {modality === 'virtual'
                        ? uiT('Enlace o plataforma (opcional)')
                        : uiT('Aula o salón (opcional)')}
                </label>

                <input
                    id="schedule-room"
                    value={room}
                    onChange={event => setRoom(event.target.value)}
                    placeholder={
                        modality === 'virtual'
                            ? uiT('Ej. Zoom, Meet, Teams...')
                            : uiT('Ej. Aula A-305')
                    }
                />

                <div className="uf-option">
                    <div className="uf-option-icon">
                        <Bell size={22} />
                    </div>

                    <div className="uf-option-info">
                        <h3>{uiT("Recordatorios de clase")}</h3>

                        <p>{uiT("Configura avisos antes de cada clase.")}</p>
                    </div>

                    <button
                        type="button"
                        role="switch"
                        aria-label={uiT("Recordatorios de clase")}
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
                            <p>{uiT("¿Con cuánto tiempo de anticipación?")}</p>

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

                            <small>{uiT("Recibirás notificaciones antes de cada clase durante el ciclo académico activo. Los avisos requieren permisos de notificación en tu dispositivo móvil.")}</small>
                        </motion.div>
                    )}
                </AnimatePresence>

                <div className="uf-course-preview">
                    <small>{uiT("VISTA PREVIA DE LA CLASE")}</small>

                    <div className="uf-course-preview-content">
                        <div className="uf-course-preview-icon">
                            <CalendarDays size={25} />
                        </div>

                        <div>
                            <h3>
                                {selectedCourse?.name || uiT('Selecciona un curso')}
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
                                    ? uiT('Virtual')
                                    : uiT('Presencial')}
                                {' · '}
                                {classType === 'theory'
                                    ? uiT('Teoría')
                                    : uiT('Práctica')}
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
                        ? uiT('Guardar cambios')
                        : uiT('Guardar horario')}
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
                            aria-label={uiT("Confirmar horario")}
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                        >
                            <div className="uf-dialog-icon">
                                <CalendarDays size={30} />
                            </div>

                            <h3>
                                {initialData
                                    ? uiT('¿Guardar los cambios?')
                                    : uiT('¿Registrar esta clase?')}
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
                                >{uiT("Cancelar")}</button>

                                <button
                                    disabled={saving}
                                    onClick={confirmSave}
                                >
                                    {saving ? uiT('Guardando...') : uiT('Confirmar')}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
}
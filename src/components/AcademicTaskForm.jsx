import { uiT } from "../services/i18n";

import { useState } from 'react';
import { motion } from 'motion/react';
import { format } from 'date-fns';

import {
    ClipboardList,
    CalendarDays,
    Clock,
    Bell,
    BookOpen,
    FileText,
    Check,
    ArrowLeft,
    MapPin,
    Flag
} from 'lucide-react';

import {
    academicTaskTypes
} from '../services/academicTaskService';

const reminderOptions = [
    { value: 0, label: uiT('A la hora indicada') },
    { value: 5, label: uiT('5 minutos antes') },
    { value: 15, label: uiT('15 minutos antes') },
    { value: 30, label: uiT('30 minutos antes') },
    { value: 60, label: uiT('1 hora antes') },
    { value: 120, label: uiT('2 horas antes') },
    { value: 1440, label: uiT('1 día antes') },
    { value: 2880, label: uiT('2 días antes') },
    { value: 10080, label: uiT('1 semana antes') }
];

export default function AcademicTaskForm({
    cycle,
    courses = [],
    initialData = null,
    onSave,
    onCancel
}) {
    const [form, setForm] = useState({
        title: '',
        description: '',
        cycleId: cycle.id,
        courseId: courses[0]?.id || '',
        type: 'task',
        dueDate: format(new Date(), 'yyyy-MM-dd'),
        dueTime: '',
        location: '',
        priority: 'normal',
        reminders: [1440],
        ...initialData
    });

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    function update(field, value) {
        setForm(current => ({
            ...current,
            [field]: value
        }));

        setError('');
    }

    function toggleReminder(value) {
        setForm(current => ({
            ...current,
            reminders: current.reminders.includes(value)
                ? current.reminders.filter(item => item !== value)
                : [...current.reminders, value]
        }));
    }

    async function handleSubmit(event) {
        event.preventDefault();

        if (saving) return;

        if (!form.title.trim() || !form.courseId || !form.dueDate) {
            setError(uiT('Completa los campos obligatorios.'));
            return;
        }

        setSaving(true);
        setError('');

        try {
            await onSave({
                ...form,
                title: form.title.trim(),
                description: form.description.trim(),
                courseId: Number(form.courseId)
            });
        } catch (error) {
            setError(
                error.message || uiT('No se pudo guardar la actividad.')
            );
        } finally {
            setSaving(false);
        }
    }

    return (
        <motion.form
            className="event-form"
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
        >
            <div className="form-heading">
                <ClipboardList size={28} />

                <h2>
                    {initialData
                        ? uiT('Editar actividad')
                        : uiT('Nueva actividad académica')}
                </h2>

                <p>{uiT("Organiza tus pendientes y sincronízalos con tu agenda.")}</p>
            </div>

            <div className="form-field">
                <span>{uiT("Tipo de actividad")}</span>

                <div className="at-type-grid">
                    {academicTaskTypes.map(type => (
                        <button
                            key={type.id}
                            type="button"
                            aria-pressed={form.type === type.id}
                            className={`at-type-button ${form.type === type.id
                                    ? 'selected'
                                    : ''
                                }`}
                            style={{
                                '--type-color': type.color
                            }}
                            onClick={() => update('type', type.id)}
                        >
                            {type.label}
                        </button>
                    ))}
                </div>
            </div>

            <label className="form-field">
                <span>{uiT("Título *")}</span>

                <input
                    required
                    maxLength={150}
                    placeholder={uiT("¿Qué necesitas realizar?")}
                    value={form.title}
                    onChange={e => update('title', e.target.value)}
                />
            </label>

            <label className="form-field">
                <span>
                    <BookOpen size={16} />{uiT(" Curso *")}</span>

                <select
                    required
                    value={form.courseId}
                    onChange={e => update(
                        'courseId',
                        Number(e.target.value)
                    )}
                >
                    <option value="">{uiT("Selecciona un curso")}</option>

                    {courses.map(course => (
                        <option key={course.id} value={course.id}>
                            {course.name}
                        </option>
                    ))}
                </select>
            </label>

            <label className="form-field">
                <span>
                    <FileText size={16} />{uiT(" Descripción")}</span>

                <textarea
                    rows={4}
                    placeholder={uiT("Indicaciones, temas o detalles...")}
                    value={form.description}
                    onChange={e =>
                        update('description', e.target.value)
                    }
                />
            </label>

            <div className="form-grid">
                <label className="form-field">
                    <span>
                        <CalendarDays size={16} />{uiT(" Fecha *")}</span>

                    <input
                        type="date"
                        required
                        value={form.dueDate}
                        onChange={e =>
                            update('dueDate', e.target.value)
                        }
                    />
                </label>

                <label className="form-field">
                    <span>
                        <Clock size={16} />{uiT(" Hora")}</span>

                    <input
                        type="time"
                        value={form.dueTime}
                        onChange={e =>
                            update('dueTime', e.target.value)
                        }
                    />
                </label>
            </div>

            <label className="form-field">
                <span>
                    <MapPin size={16} />{uiT(" Ubicación")}</span>

                <input
                    placeholder={uiT("Aula, plataforma o lugar")}
                    value={form.location}
                    onChange={e =>
                        update('location', e.target.value)
                    }
                />
            </label>

            <label className="form-field">
                <span>
                    <Flag size={16} />{uiT(" Prioridad")}</span>

                <select
                    value={form.priority}
                    onChange={e =>
                        update('priority', e.target.value)
                    }
                >
                    <option value="low">{uiT("Baja")}</option>
                    <option value="normal">Normal</option>
                    <option value="high">{uiT("Alta")}</option>
                </select>
            </label>

            <div className="form-field">
                <span>
                    <Bell size={16} />{uiT(" Recordatorios")}</span>

                <div className="reminder-grid">
                    {reminderOptions.map(option => (
                        <button
                            key={option.value}
                            type="button"
                            aria-pressed={
                                form.reminders.includes(option.value)
                            }
                            className={`reminder-chip ${form.reminders.includes(option.value)
                                    ? 'selected'
                                    : ''
                                }`}
                            onClick={() =>
                                toggleReminder(option.value)
                            }
                        >
                            {form.reminders.includes(option.value) && (
                                <Check size={14} />
                            )}

                            {option.label}
                        </button>
                    ))}
                </div>

                {!form.dueTime && (
                    <p className="form-hint">{uiT("Sin una hora indicada, los recordatorios utilizarán las 9:00 a. m. como referencia.")}</p>
                )}
            </div>

            <div className="at-sync-notice">
                <CalendarDays size={22} />

                <div>
                    <strong>{uiT("Sincronización con tu agenda")}</strong>

                    <p>{uiT("Esta actividad también aparecerá automáticamente en tu calendario personal.")}</p>
                </div>
            </div>

            {error && (
                <p className="form-error" role="alert">
                    {error}
                </p>
            )}

            <button
                type="submit"
                className="primary-button full-button"
                disabled={saving}
            >
                <Check size={19} />

                {saving ? uiT('Guardando...') : uiT('Guardar actividad')}
            </button>

            <button
                type="button"
                className="secondary-button full-button"
                onClick={onCancel}
                disabled={saving}
            >
                <ArrowLeft size={18} />{uiT("Cancelar")}</button>
        </motion.form>
    );
}

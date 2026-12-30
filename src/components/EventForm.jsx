
import { useState } from 'react';
import { motion } from 'motion/react';
import { format } from 'date-fns';
import {
  CalendarDays, Clock, Bell, MapPin,
  FileText, Check, X, ArrowLeft
} from 'lucide-react';

import {
  recurrenceOptions,
  recurrenceDays,
  getDefaultRecurrence,
  validateRecurrence
} from '../services/recurrenceService';

const reminderOptions = [
  { value: 0, label: 'A la hora del evento' },
  { value: 5, label: '5 minutos antes' },
  { value: 15, label: '15 minutos antes' },
  { value: 30, label: '30 minutos antes' },
  { value: 60, label: '1 hora antes' },
  { value: 120, label: '2 horas antes' },
  { value: 1440, label: '1 día antes' },
  { value: 2880, label: '2 días antes' },
  { value: 10080, label: '1 semana antes' }
];

export default function EventForm({
  initialData = {},
  onConfirm,
  onCancel,
  profile
}) {
  const isAcademicTask =
    initialData.source === 'academicTask';

  const isRecurringEdit = Boolean(
    initialData.id && initialData.seriesId
  );

  const [editScope, setEditScope] = useState('single');

  const categories = [
    { value: 'personal', label: 'Personal' },
    { value: 'university', label: 'Estudios' },
    { value: 'dalia', label: profile?.specialPersonName || 'Persona especial' },
    { value: 'work', label: 'Trabajo' },
    { value: 'other', label: 'Otros' }
  ].filter(category =>
    category.value !== 'dalia' ||
    profile?.specialSectionEnabled ||
    initialData.category === 'dalia'
  );

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'personal',
    date: format(new Date(), 'yyyy-MM-dd'),
    time: '',
    endTime: '',
    location: '',
    reminders: [],
    priority: 'normal',
    ...initialData,
    recurrence: {
      ...getDefaultRecurrence(),
      ...initialData.recurrence
    }
  });

  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function update(field, value) {
    setForm(current => ({
      ...current,
      [field]: value
    }));
    setError('');
  }

  function updateRecurrence(field, value) {
    setForm(current => ({
      ...current,
      recurrence: {
        ...current.recurrence,
        [field]: value,
        ...(field === 'frequency' && value !== 'custom'
          ? { interval: 1 }
          : {})
      }
    }));

    setError('');
  }

  function toggleRecurrenceDay(day) {
    setForm(current => ({
      ...current,
      recurrence: {
        ...current.recurrence,
        weekdays: current.recurrence.weekdays.includes(day)
          ? current.recurrence.weekdays.filter(
            item => item !== day
          )
          : [...current.recurrence.weekdays, day]
      }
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

  function review(event) {
    event.preventDefault();

    if (!form.title.trim() || !form.date) {
      setError('Completa el asunto y la fecha.');
      return;
    }

    if (form.endTime && (!form.time || form.endTime <= form.time)) {
      setError('La hora final debe ser posterior a la inicial.');
      return;
    }

    if (!isAcademicTask && !initialData.id) {
      try {
        validateRecurrence(
          form.recurrence,
          form.date
        );
      } catch (err) {
        setError(err.message);
        return;
      }
    }

    setError('');
    setPreview(true);
  }

  async function confirm() {
    if (saving) return;

    setSaving(true);
    setError('');

    try {
      const data = {
        title: form.title.trim(),
        description: (form.description || '').trim(),
        category: form.category,
        date: form.date,
        time: form.time,
        endTime: form.endTime,
        location: form.location,
        priority: form.priority,
        reminders: form.reminders,
        allDay: !form.time
      };

      if (!initialData.id) {
        data.recurrence = form.recurrence;
      }

      await onConfirm(data, editScope);

    } catch (err) {
      setError(err.message || 'No se pudo guardar la actividad.');
    } finally {
      setSaving(false);
    }
  }

  if (preview) {
    return (
      <motion.div
        className="event-form"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <div className="form-heading">
          <Check size={26} />
          <h2>Confirmar actividad</h2>
          <p>Revisa los datos antes de guardar.</p>
        </div>

        <div className="confirmation-details">

          {isRecurringEdit && (
            <div>
              <span>Alcance de edición</span>

              <strong>
                {editScope === 'single'
                  ? 'Solo esta actividad'
                  : editScope === 'future'
                    ? 'Esta y las siguientes'
                    : 'Toda la serie'}
              </strong>

              {editScope !== 'single' && (
                <small>
                  Las actividades completadas y las fechas
                  originales se conservarán.
                </small>
              )}
            </div>
          )}
          <div>
            <span>Asunto</span>
            <strong>{form.title}</strong>
          </div>

          <div>
            <span>Categoría</span>
            <strong>
              {categories.find(c => c.value === form.category)?.label}
            </strong>
          </div>

          <div>
            <span>
              {isRecurringEdit && editScope !== 'single'
                ? 'Fecha de la actividad seleccionada'
                : 'Fecha'}
            </span>
            <strong>{form.date.split('-').reverse().join('/')}</strong>
          </div>

          {!isAcademicTask && !initialData.id && (
            <>
              <div>
                <span>Repetición</span>
                <strong>
                  {form.recurrence.frequency === 'custom'
                    ? form.recurrence.customUnit === 'days'
                      ? `Cada ${form.recurrence.interval} día(s)`
                      : recurrenceDays
                        .filter(day =>
                          form.recurrence.weekdays.includes(day.value)
                        )
                        .map(day => day.label)
                        .join(', ')
                    : recurrenceOptions.find(
                      option =>
                        option.value === form.recurrence.frequency
                    )?.label}
                </strong>
              </div>

              {form.recurrence.frequency !== 'none' && (
                <div>
                  <span>Fin de repetición</span>
                  <strong>
                    {form.recurrence.endType === 'date'
                      ? form.recurrence.endDate
                        .split('-')
                        .reverse()
                        .join('/')
                      : 'Sin fecha de finalización'}
                  </strong>
                </div>
              )}
            </>
          )}

          <div>
            <span>Horario</span>
            <strong>
              {form.time || 'Todo el día'}
              {form.endTime && ` - ${form.endTime}`}
            </strong>
          </div>

          <div>
            <span>Motivo o descripción</span>
            <strong>{form.description || 'Sin descripción'}</strong>
          </div>

          <div>
            <span>Ubicación</span>
            <strong>{form.location || 'Sin especificar'}</strong>
          </div>

          <div>
            <span>Prioridad</span>
            <strong>
              {form.priority === 'high' ? 'Alta' :
                form.priority === 'low' ? 'Baja' : 'Normal'}
            </strong>
          </div>

          <div>
            <span>Recordatorios</span>
            <strong>
              {form.reminders.length
                ? form.reminders.map(value =>
                  reminderOptions.find(r => r.value === value)?.label
                ).join(', ')
                : 'Sin recordatorios'}
            </strong>
            {!form.time && form.reminders.length > 0 && (
              <small>Hora de referencia: 9:00 a. m.</small>
            )}
          </div>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <button
          className="primary-button full-button"
          onClick={confirm}
          disabled={saving}
        >
          <Check size={19} />
          {saving ? 'Guardando...' : 'Confirmar y guardar'}
        </button>

        <div className="form-actions">
          <button
            className="secondary-button"
            onClick={() => setPreview(false)}
            disabled={saving}
          >
            <ArrowLeft size={17} /> Modificar
          </button>

          <button
            className="secondary-button"
            onClick={onCancel}
            disabled={saving}
          >
            <X size={17} /> Cancelar
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <form className="event-form" onSubmit={review}>
      <div className="form-heading">
        <CalendarDays size={26} />
        <h2>Datos de la actividad</h2>
        <p>Organiza lo que necesitas recordar.</p>
      </div>

      {isAcademicTask && (
        <div className="at-sync-notice">
          <CalendarDays size={22} />

          <div>
            <strong>Actividad académica vinculada</strong>

            <p>
              Los cambios también se reflejarán
              en tus estudios.
            </p>

            <p>
              Curso: {initialData.courseName}
            </p>
          </div>
        </div>
      )}

      {isRecurringEdit && (
        <div className="form-field">
          <span>🔁 Editar actividad recurrente</span>

          <div className="recurrence-delete-options">
            {[
              {
                value: 'single',
                title: 'Solo esta actividad',
                description: 'Modificar únicamente esta repetición.'
              },
              {
                value: 'future',
                title: 'Esta y las siguientes',
                description: 'Conservar las actividades anteriores.'
              },
              {
                value: 'all',
                title: 'Toda la serie',
                description: 'Modificar todas las repeticiones pendientes.'
              }
            ].map(option => (
              <button
                key={option.value}
                type="button"
                aria-pressed={editScope === option.value}
                className={`recurrence-delete-option ${editScope === option.value ? 'selected' : ''
                  }`}
                onClick={() => {
                  setEditScope(option.value);

                  if (option.value !== 'single') {
                    update('date', initialData.date);
                  }
                }}
              >
                <span className="recurrence-radio" />

                <div>
                  <strong>{option.title}</strong>
                  <small>{option.description}</small>
                </div>
              </button>
            ))}
          </div>

          {editScope !== 'single' && (
            <p className="form-hint">
              Se conservarán las fechas originales y las
              actividades completadas.
            </p>
          )}
        </div>
      )}

      <label className="form-field">
        <span>Asunto *</span>
        <input
          required
          maxLength={150}
          placeholder="¿Qué necesitas hacer?"
          value={form.title}
          onChange={e => update('title', e.target.value)}
        />
      </label>


      <label className="form-field">
        <span><FileText size={16} /> Motivo o descripción</span>
        <textarea
          rows={3}
          placeholder="Agrega los detalles..."
          value={form.description}
          onChange={e => update('description', e.target.value)}
        />
      </label>

      <label className="form-field">
        <span>Categoría</span>
        <select
          value={form.category}
          disabled={isAcademicTask}
          onChange={e => update('category', e.target.value)}
        >
          {categories.map(category => (
            <option key={category.value} value={category.value}>
              {category.label}
            </option>
          ))}
        </select>
      </label>

      <label className="form-field">
        <span><CalendarDays size={16} /> Fecha *</span>
        <input
          type="date"
          required
          disabled={isRecurringEdit && editScope !== 'single'}
          value={form.date}
          onChange={e => update('date', e.target.value)}
        />
      </label>

      <div className="form-grid">
        <label className="form-field">
          <span><Clock size={16} /> Hora inicial</span>
          <input
            type="time"
            value={form.time}
            onChange={e => {
              update('time', e.target.value);
              if (!e.target.value) update('endTime', '');
            }}
          />
        </label>

        <label className="form-field">
          <span>Hora final</span>
          <input
            type="time"
            disabled={!form.time || isAcademicTask}
            value={form.endTime}
            onChange={e => update('endTime', e.target.value)}
          />
        </label>
      </div>

      <p className="form-hint">
        Si no seleccionas una hora, se registrará como actividad de todo el día.
      </p>

      {!isAcademicTask && !initialData.id && (
        <div className="form-field">
          <span>🔁 Repetición</span>

          <select
            value={form.recurrence.frequency}
            onChange={e =>
              updateRecurrence('frequency', e.target.value)
            }
          >
            {recurrenceOptions.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          {form.recurrence.frequency === 'custom' && (
            <>
              <select
                value={form.recurrence.customUnit}
                onChange={e =>
                  updateRecurrence('customUnit', e.target.value)
                }
              >
                <option value="days">Cada ciertos días</option>
                <option value="weekdays">Días de la semana</option>
              </select>

              {form.recurrence.customUnit === 'days' && (
                <label className="form-field">
                  <span>Repetir cada (días)</span>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={form.recurrence.interval}
                    onChange={e =>
                      updateRecurrence('interval', Number(e.target.value))
                    }
                  />
                </label>
              )}

              {form.recurrence.customUnit === 'weekdays' && (
                <div className="recurrence-weekdays">
                  {recurrenceDays.map(day => (
                    <button
                      key={day.value}
                      type="button"
                      aria-pressed={form.recurrence.weekdays.includes(day.value)}
                      className={`reminder-chip ${form.recurrence.weekdays.includes(day.value)
                        ? 'selected'
                        : ''
                        }`}
                      onClick={() => toggleRecurrenceDay(day.value)}
                    >
                      {day.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {form.recurrence.frequency !== 'none' && (
            <div className="form-field">
              <span>Finalizar repetición</span>

              <select
                value={form.recurrence.endType}
                onChange={e =>
                  updateRecurrence('endType', e.target.value)
                }
              >
                <option value="never">Nunca</option>
                <option value="date">En una fecha específica</option>
              </select>

              {form.recurrence.endType === 'date' && (
                <input
                  type="date"
                  required
                  min={form.date}
                  value={form.recurrence.endDate}
                  onChange={e =>
                    updateRecurrence('endDate', e.target.value)
                  }
                />
              )}
            </div>
          )}
        </div>
      )}

      <label className="form-field">
        <span><MapPin size={16} /> Ubicación</span>
        <input
          placeholder="Lugar de la actividad (opcional)"
          value={form.location}
          onChange={e => update('location', e.target.value)}
        />
      </label>

      <label className="form-field">
        <span>Prioridad</span>
        <select
          value={form.priority}
          onChange={e => update('priority', e.target.value)}
        >
          <option value="low">Baja</option>
          <option value="normal">Normal</option>
          <option value="high">Alta</option>
        </select>
      </label>

      <div className="form-field">
        <span><Bell size={16} /> Recordatorios</span>
        <p className="form-hint">
          Puedes seleccionar varios recordatorios.
        </p>

        <div className="reminder-grid">
          {reminderOptions.map(option => (
            <button
              key={option.value}
              type="button"
              aria-pressed={form.reminders.includes(option.value)}
              className={`reminder-chip ${form.reminders.includes(option.value) ? 'selected' : ''
                }`}
              onClick={() => toggleReminder(option.value)}
            >
              {form.reminders.includes(option.value) && <Check size={14} />}
              {option.label}
            </button>
          ))}
        </div>

        {!form.time && (
          <p className="form-hint">
            Las actividades sin hora utilizarán las 9:00 a. m.
            como referencia para sus recordatorios.
          </p>
        )}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}

      <button type="submit" className="primary-button full-button">
        Revisar actividad
      </button>

      <button
        type="button"
        className="secondary-button full-button"
        onClick={onCancel}
      >
        Cancelar
      </button>
    </form>
  );
}

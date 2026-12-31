import { uiT, uiFmt } from "../services/i18n";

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
  { value: 0, label: uiT('A la hora del evento') },
  { value: 5, label: uiT('5 minutos antes') },
  { value: 15, label: uiT('15 minutos antes') },
  { value: 30, label: uiT('30 minutos antes') },
  { value: 60, label: uiT('1 hora antes') },
  { value: 120, label: uiT('2 horas antes') },
  { value: 1440, label: uiT('1 día antes') },
  { value: 2880, label: uiT('2 días antes') },
  { value: 10080, label: uiT('1 semana antes') }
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
    { value: 'university', label: uiT('Estudios') },
    { value: 'dalia', label: profile?.specialPersonName || 'Persona especial' },
    { value: 'work', label: uiT('Trabajo') },
    { value: 'other', label: uiT('Otros') }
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
      setError(uiT('Completa el asunto y la fecha.'));
      return;
    }

    if (form.endTime && (!form.time || form.endTime <= form.time)) {
      setError(uiT('La hora final debe ser posterior a la inicial.'));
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
      setError(err.message || uiT('No se pudo guardar la actividad.'));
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
          <h2>{uiT("Confirmar actividad")}</h2>
          <p>{uiT("Revisa los datos antes de guardar.")}</p>
        </div>

        <div className="confirmation-details">

          {isRecurringEdit && (
            <div>
              <span>{uiT("Alcance de edición")}</span>

              <strong>
                {editScope === 'single'
                  ? uiT('Solo esta actividad')
                  : editScope === 'future'
                    ? uiT('Esta y las siguientes')
                    : uiT('Toda la serie')}
              </strong>

              {editScope !== 'single' && (
                <small>{uiT("Las actividades completadas y las fechas originales se conservarán.")}</small>
              )}
            </div>
          )}
          <div>
            <span>{uiT("Asunto")}</span>
            <strong>{form.title}</strong>
          </div>

          <div>
            <span>{uiT("Categoría")}</span>
            <strong>
              {categories.find(c => c.value === form.category)?.label}
            </strong>
          </div>

          <div>
            <span>
              {isRecurringEdit && editScope !== 'single'
                ? uiT('Fecha de la actividad seleccionada')
                : uiT('Fecha')}
            </span>
            <strong>{form.date.split('-').reverse().join('/')}</strong>
          </div>

          {!isAcademicTask && !initialData.id && (
            <>
              <div>
                <span>{uiT("Repetición")}</span>
                <strong>
                  {form.recurrence.frequency === 'custom'
                    ? form.recurrence.customUnit === 'days'
                      ? uiFmt("Cada {{0}} día(s)",(form.recurrence.interval))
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
                  <span>{uiT("Fin de repetición")}</span>
                  <strong>
                    {form.recurrence.endType === 'date'
                      ? form.recurrence.endDate
                        .split('-')
                        .reverse()
                        .join('/')
                      : uiT('Sin fecha de finalización')}
                  </strong>
                </div>
              )}
            </>
          )}

          <div>
            <span>{uiT("Horario")}</span>
            <strong>
              {form.time || uiT('Todo el día')}
              {form.endTime && ` - ${form.endTime}`}
            </strong>
          </div>

          <div>
            <span>{uiT("Motivo o descripción")}</span>
            <strong>{form.description || uiT('Sin descripción')}</strong>
          </div>

          <div>
            <span>{uiT("Ubicación")}</span>
            <strong>{form.location || uiT('Sin especificar')}</strong>
          </div>

          <div>
            <span>{uiT("Prioridad")}</span>
            <strong>
              {form.priority === 'high' ? uiT('Alta') :
                form.priority === 'low' ? uiT('Baja') : 'Normal'}
            </strong>
          </div>

          <div>
            <span>{uiT("Recordatorios")}</span>
            <strong>
              {form.reminders.length
                ? form.reminders.map(value =>
                  reminderOptions.find(r => r.value === value)?.label
                ).join(', ')
                : uiT('Sin recordatorios')}
            </strong>
            {!form.time && form.reminders.length > 0 && (
              <small>{uiT("Hora de referencia: 9:00 a. m.")}</small>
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
          {saving ? uiT('Guardando...') : uiT('Confirmar y guardar')}
        </button>

        <div className="form-actions">
          <button
            className="secondary-button"
            onClick={() => setPreview(false)}
            disabled={saving}
          >
            <ArrowLeft size={17} />{uiT(" Modificar")}</button>

          <button
            className="secondary-button"
            onClick={onCancel}
            disabled={saving}
          >
            <X size={17} />{uiT(" Cancelar")}</button>
        </div>
      </motion.div>
    );
  }

  return (
    <form className="event-form" onSubmit={review}>
      <div className="form-heading">
        <CalendarDays size={26} />
        <h2>{uiT("Datos de la actividad")}</h2>
        <p>{uiT("Organiza lo que necesitas recordar.")}</p>
      </div>

      {isAcademicTask && (
        <div className="at-sync-notice">
          <CalendarDays size={22} />

          <div>
            <strong>{uiT("Actividad académica vinculada")}</strong>

            <p>{uiT("Los cambios también se reflejarán en tus estudios.")}</p>

            <p>{uiT("Curso: ")}{initialData.courseName}
            </p>
          </div>
        </div>
      )}

      {isRecurringEdit && (
        <div className="form-field">
          <span>{uiT("🔁 Editar actividad recurrente")}</span>

          <div className="recurrence-delete-options">
            {[
              {
                value: 'single',
                title: uiT('Solo esta actividad'),
                description: uiT('Modificar únicamente esta repetición.')
              },
              {
                value: 'future',
                title: uiT('Esta y las siguientes'),
                description: uiT('Conservar las actividades anteriores.')
              },
              {
                value: 'all',
                title: uiT('Toda la serie'),
                description: uiT('Modificar todas las repeticiones pendientes.')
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
            <p className="form-hint">{uiT("Se conservarán las fechas originales y las actividades completadas.")}</p>
          )}
        </div>
      )}

      <label className="form-field">
        <span>{uiT("Asunto *")}</span>
        <input
          required
          maxLength={150}
          placeholder={uiT("¿Qué necesitas hacer?")}
          value={form.title}
          onChange={e => update('title', e.target.value)}
        />
      </label>


      <label className="form-field">
        <span><FileText size={16} />{uiT(" Motivo o descripción")}</span>
        <textarea
          rows={3}
          placeholder={uiT("Agrega los detalles...")}
          value={form.description}
          onChange={e => update('description', e.target.value)}
        />
      </label>

      <label className="form-field">
        <span>{uiT("Categoría")}</span>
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
        <span><CalendarDays size={16} />{uiT(" Fecha *")}</span>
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
          <span><Clock size={16} />{uiT(" Hora inicial")}</span>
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
          <span>{uiT("Hora final")}</span>
          <input
            type="time"
            disabled={!form.time || isAcademicTask}
            value={form.endTime}
            onChange={e => update('endTime', e.target.value)}
          />
        </label>
      </div>

      <p className="form-hint">{uiT("Si no seleccionas una hora, se registrará como actividad de todo el día.")}</p>

      {!isAcademicTask && !initialData.id && (
        <div className="form-field">
          <span>{uiT("🔁 Repetición")}</span>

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
                <option value="days">{uiT("Cada ciertos días")}</option>
                <option value="weekdays">{uiT("Días de la semana")}</option>
              </select>

              {form.recurrence.customUnit === 'days' && (
                <label className="form-field">
                  <span>{uiT("Repetir cada (días)")}</span>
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
              <span>{uiT("Finalizar repetición")}</span>

              <select
                value={form.recurrence.endType}
                onChange={e =>
                  updateRecurrence('endType', e.target.value)
                }
              >
                <option value="never">{uiT("Nunca")}</option>
                <option value="date">{uiT("En una fecha específica")}</option>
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
        <span><MapPin size={16} />{uiT(" Ubicación")}</span>
        <input
          placeholder={uiT("Lugar de la actividad (opcional)")}
          value={form.location}
          onChange={e => update('location', e.target.value)}
        />
      </label>

      <label className="form-field">
        <span>{uiT("Prioridad")}</span>
        <select
          value={form.priority}
          onChange={e => update('priority', e.target.value)}
        >
          <option value="low">{uiT("Baja")}</option>
          <option value="normal">Normal</option>
          <option value="high">{uiT("Alta")}</option>
        </select>
      </label>

      <div className="form-field">
        <span><Bell size={16} />{uiT(" Recordatorios")}</span>
        <p className="form-hint">{uiT("Puedes seleccionar varios recordatorios.")}</p>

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
          <p className="form-hint">{uiT("Las actividades sin hora utilizarán las 9:00 a. m. como referencia para sus recordatorios.")}</p>
        )}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}

      <button type="submit" className="primary-button full-button">{uiT("Revisar actividad")}</button>

      <button
        type="button"
        className="secondary-button full-button"
        onClick={onCancel}
      >{uiT("Cancelar")}</button>
    </form>
  );
}

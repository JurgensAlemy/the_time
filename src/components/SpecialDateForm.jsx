import { uiT } from "../services/i18n";
import { useState } from 'react';
import { motion } from 'motion/react';
import {
  X, Heart, Cake, CalendarHeart, Gift,
  Sparkles, Bell, Repeat, CalendarDays,
  LoaderCircle
} from 'lucide-react';

import '../styles/special-dates.css';

export const specialDateCategories = [
  { id: 'anniversary', label: uiT('Aniversario'), icon: Heart },
  { id: 'birthday', label: uiT('Cumpleaños'), icon: Cake },
  { id: 'romantic', label: uiT('Romántica'), icon: CalendarHeart },
  { id: 'celebration', label: uiT('Celebración'), icon: Gift },
  { id: 'other', label: uiT('Otros'), icon: Sparkles }
];

function getToday() {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-');
}

export default function SpecialDateForm({
  initialData = null,
  onSave,
  onCancel
}) {
  const [title, setTitle] = useState(
    initialData?.title || ''
  );

  const [date, setDate] = useState(
    initialData?.date || getToday()
  );

  const [description, setDescription] = useState(
    initialData?.description || ''
  );

  const [category, setCategory] = useState(
    initialData?.category || 'romantic'
  );

  const [annual, setAnnual] = useState(
    initialData?.annual ?? true
  );

  const [reminderEnabled, setReminderEnabled] = useState(
    initialData?.reminderEnabled ?? true
  );

  const [reminderTime, setReminderTime] = useState(
    initialData?.reminderTime || '09:00'
  );

  const [reminderDays, setReminderDays] = useState(
    initialData?.reminderDays || [0]
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const reminderOptions = [
    { value: 0, label: uiT('El mismo día') },
    { value: 1, label: uiT('1 día antes') },
    { value: 3, label: uiT('3 días antes') },
    { value: 7, label: uiT('1 semana antes') }
  ];

  function toggleReminder(value) {
    setReminderDays(previous =>
      previous.includes(value)
        ? previous.filter(day => day !== value)
        : [...previous, value].sort((a, b) => a - b)
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    if (!title.trim() || !date) {
      setError(uiT('Completa el nombre y la fecha.'));
      return;
    }

    if (
      reminderEnabled &&
      (!reminderDays.length || !reminderTime)
    ) {
      setError(uiT('Configura al menos un recordatorio y su hora.'));
      return;
    }

    setSaving(true);
    setError('');

    try {
      await onSave({
        title: title.trim(),
        date,
        description: description.trim(),
        category,
        annual,
        reminderEnabled,
        reminderTime,
        reminderDays
      });
    } catch {
      setError(uiT('No se pudo guardar la fecha especial.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.form
      className="special-date-form"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      onSubmit={handleSubmit}
    >
      <div className="sd-form-heading">
        <div>
          <h2>
            {initialData
              ? uiT('Editar fecha especial')
              : uiT('Nueva fecha especial')}
          </h2>

          <p>{uiT("Hay días que nunca queremos olvidar.")}</p>
        </div>

        <button
          type="button"
          className="sd-close"
          onClick={onCancel}
          disabled={saving}
          aria-label={uiT("Cerrar formulario")}
        >
          <X size={22} />
        </button>
      </div>

      <div className="sd-form-decoration">
        <motion.div
          animate={{
            scale: [1, 1.12, 1],
            rotate: [0, -5, 5, 0]
          }}
          transition={{
            duration: 3,
            repeat: Infinity,
            repeatDelay: 1
          }}
        >
          <CalendarHeart size={43} />
        </motion.div>

        <span>{uiT("Un día para recordar")}</span>
      </div>

      <label className="sd-field">
        <span>{uiT("Nombre de la fecha")}</span>

        <input
          type="text"
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder={uiT("Ej. Nuestro primer beso")}
          maxLength={100}
          required
        />
      </label>

      <label className="sd-field">
        <span>{uiT("Fecha especial")}</span>

        <input
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
          required
        />
      </label>

      <div className="sd-field">
        <span>{uiT("Categoría")}</span>

        <div className="sd-categories">
          {specialDateCategories.map(({
            id, label, icon: Icon
          }) => (
            <motion.button
              key={id}
              type="button"
              whileTap={{ scale: 0.95 }}
              className={`sd-category ${
                category === id ? 'selected' : ''
              }`}
              onClick={() => setCategory(id)}
              aria-pressed={category === id}
            >
              <Icon size={23} />
              <span>{label}</span>
            </motion.button>
          ))}
        </div>
      </div>

      {/* Repetición anual */}

      <button
        type="button"
        className="sd-option"
        role="switch"
        aria-checked={annual}
        onClick={() => setAnnual(!annual)}
      >
        <div className="sd-option-icon">
          <Repeat size={22} />
        </div>

        <div className="sd-option-content">
          <strong>{uiT("Repetir cada año")}</strong>
          <small>{uiT("Recordar esta fecha anualmente.")}</small>
        </div>

        <div className={`sd-switch ${annual ? 'active' : ''}`}>
          <span />
        </div>
      </button>

      {/* Recordatorios */}

      <div className="sd-reminder-section">
        <button
          type="button"
          className="sd-option"
          role="switch"
          aria-checked={reminderEnabled}
          onClick={() =>
            setReminderEnabled(!reminderEnabled)
          }
        >
          <div className="sd-option-icon">
            <Bell size={22} />
          </div>

          <div className="sd-option-content">
            <strong>{uiT("Activar recordatorios")}</strong>
            <small>{uiT("No olvides ese día especial.")}</small>
          </div>

          <div
            className={`sd-switch ${
              reminderEnabled ? 'active' : ''
            }`}
          >
            <span />
          </div>
        </button>

        {reminderEnabled && (
          <motion.div
            className="sd-reminder-settings"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="sd-field">
              <span>{uiT("¿Cuándo quieres recibir el aviso?")}</span>

              <div className="sd-reminder-options">
                {reminderOptions.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    className={
                      reminderDays.includes(option.value)
                        ? 'selected'
                        : ''
                    }
                    onClick={() =>
                      toggleReminder(option.value)
                    }
                    aria-pressed={
                      reminderDays.includes(option.value)
                    }
                  >
                    <Bell size={14} />
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="sd-field">
              <span>{uiT("Hora del recordatorio")}</span>

              <input
                type="time"
                value={reminderTime}
                onChange={e =>
                  setReminderTime(e.target.value)
                }
                required
              />
            </label>
          </motion.div>
        )}
      </div>

      <label className="sd-field">
        <span>{uiT("Mensaje o descripción (opcional)")}</span>

        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder={uiT("¿Por qué este día es tan especial?")}
          rows={5}
          maxLength={2000}
        />
      </label>

      {error && (
        <p className="sd-error" role="alert">
          {error}
        </p>
      )}

      <motion.button
        type="submit"
        className="sd-save"
        whileTap={{ scale: 0.97 }}
        disabled={saving}
      >
        {saving ? (
          <LoaderCircle
            size={20}
            className="sd-spinner"
          />
        ) : (
          <CalendarDays size={20} />
        )}

        {saving
          ? uiT('Guardando...')
          : initialData
            ? uiT('Guardar cambios')
            : uiT('Guardar fecha especial')}
      </motion.button>

      <p className="sd-form-footer">{uiT("Los mejores días merecen ser recordados.")}</p>
    </motion.form>
  );
}
import { uiT } from "../services/i18n";
import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

import {
  GraduationCap, X, CalendarDays,
  Save, CheckCircle2
} from 'lucide-react';

import '../styles/university.css';

export default function CycleForm({
  initialData,
  onSave,
  onCancel
}) {
  const [name, setName] = useState(
    initialData?.name || ''
  );

  const [startDate, setStartDate] = useState(
    initialData?.startDate || ''
  );

  const [endDate, setEndDate] = useState(
    initialData?.endDate || ''
  );

  const [description, setDescription] = useState(
    initialData?.description || ''
  );

  const [active, setActive] = useState(
    initialData?.active ?? true
  );

  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!name.trim()) {
      setError(uiT('Escribe el nombre del ciclo académico.'));
      return;
    }

    if (!startDate || !endDate) {
      setError(uiT('Selecciona las fechas de inicio y fin.'));
      return;
    }

    if (endDate <= startDate) {
      setError(uiT('La fecha final debe ser posterior a la inicial.'));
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
        name: name.trim(),
        startDate,
        endDate,
        description: description.trim(),
        active
      });

      setConfirming(false);
    } catch (error) {
      setError(
        error.message || uiT('No se pudo guardar el ciclo.')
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
    >
      <div className="uf-heading">
        <div className="uf-heading-icon">
          <GraduationCap size={28} />
        </div>

        <div>
          <h2>
            {initialData ? uiT('Editar ciclo') : uiT('Nuevo ciclo')}
          </h2>

          <p>{uiT("Organiza una nueva etapa académica.")}</p>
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

      <form onSubmit={handleSubmit}>
        <label className="uf-label" htmlFor="cycle-name">{uiT("Nombre del ciclo")}</label>

        <input
          id="cycle-name"
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder={uiT("Ej. 2027 - I")}
          maxLength={60}
        />

        <div className="uf-date-grid">
          <div className="uf-field">
            <label htmlFor="cycle-start">
              <CalendarDays size={16} />{uiT("Fecha de inicio")}</label>

            <input
              id="cycle-start"
              type="date"
              value={startDate}
              onChange={event =>
                setStartDate(event.target.value)
              }
            />
          </div>

          <div className="uf-field">
            <label htmlFor="cycle-end">
              <CalendarDays size={16} />{uiT("Fecha de finalización")}</label>

            <input
              id="cycle-end"
              type="date"
              min={startDate || undefined}
              value={endDate}
              onChange={event =>
                setEndDate(event.target.value)
              }
            />
          </div>
        </div>

        <label className="uf-label" htmlFor="cycle-description">{uiT("Descripción (opcional)")}</label>

        <textarea
          id="cycle-description"
          value={description}
          onChange={event =>
            setDescription(event.target.value)
          }
          placeholder={uiT("Metas, objetivos o información del ciclo...")}
          rows={4}
        />

        <div className="uf-option">
          <div className="uf-option-icon">
            <CheckCircle2 size={22} />
          </div>

          <div className="uf-option-info">
            <h3>{uiT("Establecer como ciclo activo")}</h3>

            <p>{uiT("Utilizar este ciclo para organizar tus próximas clases y actividades.")}</p>
          </div>

          <button
            type="button"
            role="switch"
            aria-label={uiT("Establecer como ciclo activo")}
            aria-checked={active}
            className={`uf-switch ${active ? 'active' : ''}`}
            onClick={() => setActive(previous => !previous)}
          >
            <span />
          </button>
        </div>

        {active && (
          <div className="uf-information">
            <GraduationCap size={18} />

            <span>{uiT("Si tienes otro ciclo activo, dejará de estar activo, pero conservará toda su información.")}</span>
          </div>
        )}

        {error && (
          <p className="uf-error">{error}</p>
        )}

        <button type="submit" className="uf-save">
          <Save size={19} />

          {initialData
            ? uiT('Guardar cambios')
            : uiT('Guardar ciclo')}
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
              aria-label={uiT("Confirmar guardado")}
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
            >
              <div className="uf-dialog-icon">
                <GraduationCap size={30} />
              </div>

              <h3>
                {initialData
                  ? uiT('¿Guardar los cambios?')
                  : uiT('¿Crear este ciclo académico?')}
              </h3>

              <p>{uiT("Confirma que deseas guardar el ciclo «")}{name}».
              </p>

              {active && (
                <p>{uiT("Este será tu ciclo activo. Los ciclos anteriores se conservarán.")}</p>
              )}

              <div className="uf-dialog-actions">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirming(false)}
                >{uiT("Cancelar")}</button>

                <button
                  type="button"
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
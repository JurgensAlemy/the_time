import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

import {
  BookOpen, X, UserRound, GraduationCap,
  Save, CheckCircle2, Palette
} from 'lucide-react';

import '../styles/university.css';

export const courseColors = [
  '#8b7cf6',
  '#60a5fa',
  '#34d399',
  '#fbbf24',
  '#f472b6',
  '#fb923c',
  '#2dd4bf',
  '#94a3b8'
];

export default function CourseForm({
  cycle,
  initialData,
  onSave,
  onCancel
}) {
  const [name, setName] = useState(
    initialData?.name || ''
  );

  const [teacher, setTeacher] = useState(
    initialData?.teacher || ''
  );

  const [credits, setCredits] = useState(
    initialData?.credits ?? ''
  );

  const [color, setColor] = useState(
    initialData?.color || courseColors[0]
  );

  const [description, setDescription] = useState(
    initialData?.description || ''
  );

  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!cycle?.id) {
      setError('Selecciona un ciclo académico.');
      return;
    }

    if (!name.trim()) {
      setError('Escribe el nombre del curso.');
      return;
    }

    if (
      credits !== '' &&
      (!Number.isFinite(Number(credits)) ||
        Number(credits) < 0)
    ) {
      setError('Ingresa una cantidad válida de créditos.');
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
        cycleId: cycle.id,
        name: name.trim(),
        teacher: teacher.trim(),
        credits: credits === '' ? null : Number(credits),
        color,
        description: description.trim()
      });

      setConfirming(false);
    } catch (error) {
      setError(
        error.message || 'No se pudo guardar el curso.'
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
      style={{ '--uni-color': color }}
    >
      <div className="uf-heading">
        <div className="uf-heading-icon">
          <BookOpen size={27} />
        </div>

        <div>
          <h2>
            {initialData ? 'Editar curso' : 'Nuevo curso'}
          </h2>

          <p>Organiza tus asignaturas.</p>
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
          <strong>{cycle?.name || 'Sin ciclo seleccionado'}</strong>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <label className="uf-label" htmlFor="course-name">
          Nombre del curso
        </label>

        <input
          id="course-name"
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder="Ej. Programación web"
          maxLength={100}
        />

        <label
          className="uf-label uf-icon-label"
          htmlFor="course-teacher"
        >
          <UserRound size={16} />
          Docente (opcional)
        </label>

        <input
          id="course-teacher"
          value={teacher}
          onChange={event => setTeacher(event.target.value)}
          placeholder="Nombre del docente..."
          maxLength={100}
        />

        <label className="uf-label" htmlFor="course-credits">
          Créditos académicos (opcional)
        </label>

        <input
          id="course-credits"
          type="number"
          min="0"
          step="any"
          value={credits}
          onChange={event => setCredits(event.target.value)}
          placeholder="Ej. 4"
        />

        <label className="uf-label uf-icon-label">
          <Palette size={16} />
          Color del curso
        </label>

        <div className="uf-course-colors">
          {courseColors.map(item => (
            <button
              key={item}
              type="button"
              aria-label={`Seleccionar color ${item}`}
              aria-pressed={color === item}
              className={color === item ? 'selected' : ''}
              style={{ background: item }}
              onClick={() => setColor(item)}
            >
              {color === item && (
                <CheckCircle2 size={19} />
              )}
            </button>
          ))}
        </div>

        <label
          className="uf-label"
          htmlFor="course-description"
        >
          Descripción (opcional)
        </label>

        <textarea
          id="course-description"
          value={description}
          onChange={event =>
            setDescription(event.target.value)
          }
          placeholder="Información importante del curso..."
          rows={4}
        />

        <motion.div
          className="uf-course-preview"
          animate={{ borderColor: color }}
        >
          <small>VISTA PREVIA</small>

          <div className="uf-course-preview-content">
            <div className="uf-course-preview-icon">
              <BookOpen size={25} />
            </div>

            <div>
              <h3>{name.trim() || 'Nombre del curso'}</h3>

              <p>{teacher.trim() || 'Docente no asignado'}</p>

              {credits !== '' && (
                <span>{credits} créditos</span>
              )}
            </div>
          </div>
        </motion.div>

        {error && (
          <p className="uf-error">{error}</p>
        )}

        <button type="submit" className="uf-save">
          <Save size={19} />

          {initialData
            ? 'Guardar cambios'
            : 'Guardar curso'}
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
              aria-label="Confirmar guardado"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
            >
              <div className="uf-dialog-icon">
                <BookOpen size={29} />
              </div>

              <h3>
                {initialData
                  ? '¿Guardar los cambios?'
                  : '¿Registrar este curso?'}
              </h3>

              <p>
                Confirma que deseas guardar el curso
                «{name}» en el ciclo «{cycle?.name}».
              </p>

              <div className="uf-dialog-actions">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirming(false)}
                >
                  Cancelar
                </button>

                <button
                  type="button"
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
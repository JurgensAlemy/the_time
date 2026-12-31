import { uiT, uiFmt } from "../services/i18n";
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
      setError(uiT('Selecciona un ciclo académico.'));
      return;
    }

    if (!name.trim()) {
      setError(uiT('Escribe el nombre del curso.'));
      return;
    }

    if (
      credits !== '' &&
      (!Number.isFinite(Number(credits)) ||
        Number(credits) < 0)
    ) {
      setError(uiT('Ingresa una cantidad válida de créditos.'));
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
        error.message || uiT('No se pudo guardar el curso.')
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
            {initialData ? uiT('Editar curso') : uiT('Nuevo curso')}
          </h2>

          <p>{uiT("Organiza tus asignaturas.")}</p>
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
          <strong>{cycle?.name || uiT('Sin ciclo seleccionado')}</strong>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <label className="uf-label" htmlFor="course-name">{uiT("Nombre del curso")}</label>

        <input
          id="course-name"
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder={uiT("Ej. Programación web")}
          maxLength={100}
        />

        <label
          className="uf-label uf-icon-label"
          htmlFor="course-teacher"
        >
          <UserRound size={16} />{uiT("Docente (opcional)")}</label>

        <input
          id="course-teacher"
          value={teacher}
          onChange={event => setTeacher(event.target.value)}
          placeholder={uiT("Nombre del docente...")}
          maxLength={100}
        />

        <label className="uf-label" htmlFor="course-credits">{uiT("Créditos académicos (opcional)")}</label>

        <input
          id="course-credits"
          type="number"
          min="0"
          step="any"
          value={credits}
          onChange={event => setCredits(event.target.value)}
          placeholder={uiT("Ej. 4")}
        />

        <label className="uf-label uf-icon-label">
          <Palette size={16} />{uiT("Color del curso")}</label>

        <div className="uf-course-colors">
          {courseColors.map(item => (
            <button
              key={item}
              type="button"
              aria-label={uiFmt("Seleccionar color {{0}}",(item))}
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
        >{uiT("Descripción (opcional)")}</label>

        <textarea
          id="course-description"
          value={description}
          onChange={event =>
            setDescription(event.target.value)
          }
          placeholder={uiT("Información importante del curso...")}
          rows={4}
        />

        <motion.div
          className="uf-course-preview"
          animate={{ borderColor: color }}
        >
          <small>{uiT("VISTA PREVIA")}</small>

          <div className="uf-course-preview-content">
            <div className="uf-course-preview-icon">
              <BookOpen size={25} />
            </div>

            <div>
              <h3>{name.trim() || uiT('Nombre del curso')}</h3>

              <p>{teacher.trim() || uiT('Docente no asignado')}</p>

              {credits !== '' && (
                <span>{credits}{uiT(" créditos")}</span>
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
            ? uiT('Guardar cambios')
            : uiT('Guardar curso')}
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
                <BookOpen size={29} />
              </div>

              <h3>
                {initialData
                  ? uiT('¿Guardar los cambios?')
                  : uiT('¿Registrar este curso?')}
              </h3>

              <p>{uiT("Confirma que deseas guardar el curso «")}{name}{uiT("» en el ciclo «")}{cycle?.name}».
              </p>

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
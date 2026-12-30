import { useState } from 'react';
import { motion } from 'motion/react';
import {
  X, Heart, Plane, Utensils,
  ShoppingBag, Camera, Sparkles, LoaderCircle
} from 'lucide-react';

import '../styles/special-wishes.css';

export const wishCategories = [
  { id: 'travel', label: 'Viajes', icon: Plane },
  { id: 'date', label: 'Citas', icon: Utensils },
  { id: 'shopping', label: 'Compras', icon: ShoppingBag },
  { id: 'experience', label: 'Experiencias', icon: Camera },
  { id: 'other', label: 'Otros', icon: Sparkles }
];

export default function WishForm({
  initialData = null,
  onSave,
  onCancel
}) {
  const [title, setTitle] = useState(
    initialData?.title || ''
  );

  const [description, setDescription] = useState(
    initialData?.description || ''
  );

  const [category, setCategory] = useState(
    initialData?.category || 'other'
  );

  const [targetDate, setTargetDate] = useState(
    initialData?.targetDate || ''
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    if (!title.trim()) {
      setError('Escribe un título para tu deseo.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        category,
        targetDate
      });
    } catch (error) {
      setError('No se pudo guardar el deseo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.form
      className="wish-form"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      onSubmit={handleSubmit}
    >
      <div className="wish-form-heading">
        <div>
          <h2>
            {initialData
              ? 'Editar deseo'
              : 'Nuevo deseo'}
          </h2>

          <p>Los sueños son más bonitos juntos.</p>
        </div>

        <button
          type="button"
          className="wish-close"
          onClick={onCancel}
          disabled={saving}
          aria-label="Cerrar formulario"
        >
          <X size={22} />
        </button>
      </div>

      <div className="wish-form-decoration">
        <Heart size={35} fill="currentColor" />
        <span>Un sueño por cumplir</span>
      </div>

      <label className="wish-field">
        <span>¿Qué queremos hacer?</span>

        <input
          type="text"
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Ej. Viajar juntos a Cusco"
          maxLength={100}
          required
        />
      </label>

      <div className="wish-field">
        <span>Categoría</span>

        <div className="wish-categories">
          {wishCategories.map(({
            id, label, icon: Icon
          }) => (
            <motion.button
              key={id}
              type="button"
              whileTap={{ scale: 0.95 }}
              className={`wish-category ${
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

      <label className="wish-field">
        <span>Fecha objetivo (opcional)</span>

        <input
          type="date"
          value={targetDate}
          onChange={e => setTargetDate(e.target.value)}
        />

        <small>
          No todos los sueños necesitan una fecha.
        </small>
      </label>

      <label className="wish-field">
        <span>Cuéntame más</span>

        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="¿Cómo imaginamos este momento?"
          rows={5}
          maxLength={2000}
        />
      </label>

      {error && (
        <p className="wish-error" role="alert">
          {error}
        </p>
      )}

      <motion.button
        type="submit"
        className="wish-save"
        whileTap={{ scale: 0.97 }}
        disabled={saving}
      >
        {saving ? (
          <LoaderCircle
            size={20}
            className="wish-spinner"
          />
        ) : (
          <Heart size={20} />
        )}

        {saving
          ? 'Guardando...'
          : initialData
            ? 'Guardar cambios'
            : 'Guardar deseo'}
      </motion.button>

      <p className="wish-form-footer">
        Hoy un deseo, mañana un recuerdo.
      </p>
    </motion.form>
  );
}
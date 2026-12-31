import { uiT } from "../services/i18n";
import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  ImagePlus, Heart, X, Camera, LoaderCircle
} from 'lucide-react';

import { compressImage } from '../services/imageService';
import '../styles/special-moments.css';

export default function MomentForm({
  initialData = null,
  onSave,
  onCancel
}) {
  const today = new Date();

  const localDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0')
  ].join('-');

  const [title, setTitle] = useState(
    initialData?.title || ''
  );

  const [description, setDescription] = useState(
    initialData?.description || ''
  );

  const [date, setDate] = useState(
    initialData?.date || localDate
  );

  const [photo, setPhoto] = useState(
    initialData?.photo || null
  );

  const [photoOptimizationVersion, setPhotoOptimizationVersion] =
    useState(initialData?.photoOptimizationVersion ?? 0);

  const [preview, setPreview] = useState('');
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fileInput = useRef(null);

  useEffect(() => {
    if (!photo) {
      setPreview('');
      return;
    }

    const url = URL.createObjectURL(photo);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function handlePhoto(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    setProcessing(true);
    setError('');

    try {
      const compressed = await compressImage(file);

      setPhoto(compressed);
      setPhotoOptimizationVersion(1);
    } catch (error) {
      setError(error.message);
    } finally {
      setProcessing(false);
      event.target.value = '';
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving || processing) return;

    if (!title.trim() || !date) {
      setError(uiT('Completa el título y la fecha.'));
      return;
    }

    setSaving(true);
    setError('');

    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        date,
        photo,
        photoOptimizationVersion: photo
          ? photoOptimizationVersion
          : 0
      });
    } catch (error) {
      setError(uiT('No se pudo guardar el recuerdo.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.form
      className="moment-form"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      onSubmit={handleSubmit}
    >
      <div className="moment-form-heading">
        <div>
          <h2>
            {initialData
              ? uiT('Editar recuerdo')
              : uiT('Nuevo recuerdo')}
          </h2>

          <p>{uiT("Guarda un pedacito de nuestra historia.")}</p>
        </div>

        <button
          type="button"
          className="moment-close"
          onClick={onCancel}
          disabled={saving || processing}
          aria-label={uiT("Cerrar formulario")}
        >
          <X size={22} />
        </button>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        onChange={handlePhoto}
        hidden
      />

      <div className="moment-photo-container">
        {preview ? (
          <>
            <img
              src={preview}
              alt={uiT("Vista previa del recuerdo")}
              className="moment-photo-preview"
            />

            <div className="moment-photo-actions">
              <button
                type="button"
                disabled={processing || saving}
                onClick={() => fileInput.current.click()}
              >
                <Camera size={17} />{uiT("Cambiar")}</button>

              <button
                type="button"
                disabled={processing || saving}
                onClick={() => setPhoto(null)}
              >
                <X size={17} />{uiT("Quitar")}</button>
            </div>
          </>
        ) : (
          <button
            type="button"
            className="moment-photo-picker"
            onClick={() => fileInput.current.click()}
            disabled={processing || saving}
          >
            {processing ? (
              <LoaderCircle
                size={36}
                className="moment-spinner"
              />
            ) : (
              <ImagePlus size={36} />
            )}

            <strong>
              {processing
                ? uiT('Preparando fotografía...')
                : uiT('Agregar fotografía')}
            </strong>

            <span>{uiT("Selecciona una imagen de tu galería")}</span>
          </button>
        )}
      </div>

      <label className="moment-field">
        <span>{uiT("Título del recuerdo")}</span>

        <input
          type="text"
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder={uiT("Ej. Nuestra primera cita")}
          maxLength={100}
          required
        />
      </label>

      <label className="moment-field">
        <span>{uiT("Fecha del recuerdo")}</span>

        <input
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
          required
        />
      </label>

      <label className="moment-field">
        <span>{uiT("Nuestra historia")}</span>

        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder={uiT("¿Qué hizo especial ese día?")}
          rows={5}
          maxLength={3000}
        />
      </label>

      {error && (
        <p className="moment-error" role="alert">
          {error}
        </p>
      )}

      <motion.button
        type="submit"
        className="moment-save"
        whileTap={{ scale: 0.97 }}
        disabled={saving || processing}
      >
        {saving ? (
          <LoaderCircle
            size={20}
            className="moment-spinner"
          />
        ) : (
          <Heart size={20} />
        )}

        {saving
          ? uiT('Guardando...')
          : initialData
            ? uiT('Guardar cambios')
            : uiT('Guardar recuerdo')}
      </motion.button>

      <p className="moment-form-footer">{uiT("Cada momento tiene una historia.")}</p>
    </motion.form>
  );
}
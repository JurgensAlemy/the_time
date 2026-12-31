import { uiT, uiLocale } from "../services/i18n";
import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft, Plus, Heart, CalendarHeart,
  CalendarDays, Bell, Repeat, Pencil,
  Trash2, CheckCircle2, Sparkles
} from 'lucide-react';

import SpecialDateForm, {
  specialDateCategories
} from './SpecialDateForm';

import {
  getSpecialDates,
  createSpecialDate,
  updateSpecialDate,
  deleteSpecialDate,
  calculateNextDate
} from '../services/specialDateService';

import '../styles/special-dates.css';

export default function SpecialDates({
  profile,
  onBack,
  searchTarget,
  onSearchHandled
}) {
  const dates = useLiveQuery(
    () => getSpecialDates(),
    [],
    []
  );

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('upcoming');
  const [, setNow] = useState(Date.now());

  useEffect(() => {
    if (searchTarget?.type !== 'specialDate') return;

    const item = dates.find(
      date => String(date.id) === String(searchTarget.id)
    );

    if (!item) return;

    const result = calculateNextDate(
      item.date,
      item.annual
    );

    setFilter(result.isPast ? 'past' : 'upcoming');
    setEditing(item);
    setError('');
    setShowForm(true);

    onSearchHandled?.();

  }, [searchTarget, dates, onSearchHandled]);

  useEffect(() => {
    const timer = setInterval(
      () => setNow(Date.now()),
      60000
    );

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;

    const timer = setTimeout(
      () => setToast(''),
      3500
    );

    return () => clearTimeout(timer);
  }, [toast]);

  const anniversary = profile?.anniversaryDate
    ? calculateNextDate(
      profile.anniversaryDate,
      true
    )
    : null;

  const calculatedDates = dates.map(item => ({
    ...item,
    ...calculateNextDate(item.date, item.annual)
  }));

  const upcomingDates = calculatedDates
    .filter(item => !item.isPast)
    .sort((a, b) =>
      a.daysRemaining - b.daysRemaining
    );

  const pastDates = calculatedDates
    .filter(item => item.isPast)
    .sort((a, b) =>
      b.daysRemaining - a.daysRemaining
    );

  const visibleDates = filter === 'upcoming'
    ? upcomingDates
    : pastDates;

  function formatDate(date) {
    return date.toLocaleDateString(uiLocale(), {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }

  function countdown(days) {
    if (days === 0) return '¡Hoy!';
    if (days === 1) return 'Mañana';
    if (days < 0) return 'Finalizada';

    return `${days} días`;
  }

  function openCreate() {
    setEditing(null);
    setError('');
    setShowForm(true);
  }

  function openEdit(item) {
    setEditing(item);
    setError('');
    setShowForm(true);
  }

  function closeForm() {
    setEditing(null);
    setShowForm(false);
  }

  async function handleSave(data) {
    if (editing) {
      await updateSpecialDate(editing.id, data);
      setToast(uiT('Fecha actualizada correctamente'));
    } else {
      await createSpecialDate(data);
      setToast(uiT('Fecha guardada correctamente'));
    }

    const result = calculateNextDate(
      data.date,
      data.annual
    );

    setFilter(result.isPast ? 'past' : 'upcoming');

    closeForm();
  }

  async function handleDelete() {
    if (!deleting || busy) return;

    setBusy(true);
    setError('');

    try {
      await deleteSpecialDate(deleting.id);

      setDeleting(null);
      setToast(uiT('Fecha eliminada correctamente'));
    } catch {
      setError(uiT('No se pudo eliminar la fecha.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="special-dates-page">
      {showForm ? (
        <SpecialDateForm
          key={editing?.id || 'new'}
          initialData={editing}
          onSave={handleSave}
          onCancel={closeForm}
        />
      ) : (
        <>
          <div className="sd-heading">
            <button
              className="sd-close"
              onClick={onBack}
              aria-label={uiT("Volver")}
            >
              <ArrowLeft size={21} />
            </button>

            <div>
              <h2>{uiT("Fechas especiales")}</h2>
              <p>{uiT("Días que merecen ser recordados.")}</p>
            </div>
          </div>

          {/* Aniversario automático */}

          {anniversary && (
            <motion.section
              className="sd-anniversary"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className="sd-anniversary-orb" />

              <motion.div
                className="sd-anniversary-icon"
                animate={{
                  scale: [1, 1.12, 1, 1.06, 1]
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  repeatDelay: 1
                }}
              >
                <CalendarHeart size={38} />
              </motion.div>

              <span className="sd-anniversary-label">
                {anniversary.isToday
                  ? uiT('HOY ES NUESTRO ANIVERSARIO')
                  : uiT('NUESTRO PRÓXIMO ANIVERSARIO')}
              </span>

              <div className="sd-countdown">
                {anniversary.isToday ? (
                  <strong>{uiT("¡Feliz aniversario!")}</strong>
                ) : (
                  <>
                    <strong>
                      {anniversary.daysRemaining}
                    </strong>

                    <span>
                      {anniversary.daysRemaining === 1
                        ? uiT('día')
                        : uiT('días')}
                    </span>
                  </>
                )}
              </div>

              <h3>
                {formatDate(anniversary.nextDate)}
              </h3>

              <p>{uiT("Otro año escribiendo nuestra historia.")}</p>

              <div className="sd-anniversary-hearts">
                <Heart size={12} fill="currentColor" />
                <Heart size={20} fill="currentColor" />
                <Heart size={12} fill="currentColor" />
              </div>
            </motion.section>
          )}

          {/* Estadísticas */}

          <div className="sd-stats">
            <div>
              <CalendarDays size={21} />

              <strong>{upcomingDates.length}</strong>

              <span>{uiT("Próximas")}</span>
            </div>

            <div>
              <Repeat size={21} />

              <strong>
                {dates.filter(item => item.annual).length}
              </strong>

              <span>{uiT("Anuales")}</span>
            </div>

            <div>
              <Heart size={21} />

              <strong>{dates.length}</strong>

              <span>{uiT("Registradas")}</span>
            </div>
          </div>

          <motion.button
            className="sd-save"
            whileTap={{ scale: 0.97 }}
            onClick={openCreate}
          >
            <Plus size={21} />{uiT("Agregar fecha especial")}</motion.button>

          {/* Filtros */}

          <div className="sd-filters">
            <button
              className={
                filter === 'upcoming' ? 'active' : ''
              }
              onClick={() => setFilter('upcoming')}
              aria-pressed={filter === 'upcoming'}
            >{uiT("Próximas fechas")}</button>

            <button
              className={
                filter === 'past' ? 'active' : ''
              }
              onClick={() => setFilter('past')}
              aria-pressed={filter === 'past'}
            >{uiT("Fechas pasadas")}</button>
          </div>

          {/* Lista de fechas */}

          {visibleDates.length === 0 ? (
            <div className="sd-empty">
              <CalendarHeart size={40} />

              <h3>
                {filter === 'upcoming'
                  ? uiT('Días por recordar')
                  : uiT('Sin fechas pasadas')}
              </h3>

              <p>
                {filter === 'upcoming'
                  ? uiT('Agrega los días que tienen un significado especial para ustedes.')
                  : uiT('Aquí aparecerán las fechas únicas que ya pasaron.')}
              </p>
            </div>
          ) : (
            <div className="sd-list">
              <AnimatePresence>
                {visibleDates.map(item => {
                  const category =
                    specialDateCategories.find(
                      c => c.id === item.category
                    ) || specialDateCategories[4];

                  const Icon = category.icon;

                  return (
                    <motion.article
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className={`sd-card ${item.isToday ? 'today' : ''
                        }`}
                    >
                      <div className="sd-card-main">
                        <div className="sd-card-icon">
                          <Icon size={25} />
                        </div>

                        <div className="sd-card-content">
                          <span className="sd-card-category">
                            {category.label}
                          </span>

                          <h3>{item.title}</h3>

                          <span className="sd-card-date">
                            <CalendarDays size={13} />

                            {formatDate(item.nextDate)}
                          </span>
                        </div>

                        <div className="sd-card-countdown">
                          {countdown(item.daysRemaining)}
                        </div>
                      </div>

                      {item.description && (
                        <p className="sd-card-description">
                          {item.description}
                        </p>
                      )}

                      {item.isToday && (
                        <div className="sd-today-message">
                          <Sparkles size={16} />{uiT("¡Hoy es un día especial!")}</div>
                      )}

                      <div className="sd-card-tags">
                        {item.annual && (
                          <span>
                            <Repeat size={13} />{uiT("Cada año")}</span>
                        )}

                        {item.reminderEnabled && (
                          <span>
                            <Bell size={13} />{uiT("Aviso configurado")}</span>
                        )}
                      </div>

                      <div className="sd-card-actions">
                        <button
                          onClick={() => openEdit(item)}
                        >
                          <Pencil size={15} />{uiT("Editar")}</button>

                        <button
                          className="sd-delete"
                          onClick={() => {
                            setError('');
                            setDeleting(item);
                          }}
                        >
                          <Trash2 size={15} />{uiT("Eliminar")}</button>
                      </div>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          )}

          <div className="sd-footer">
            <Heart size={14} />{uiT("Hay días que el corazón nunca olvida.")}</div>
        </>
      )}

      {/* Confirmación de eliminación */}

      <AnimatePresence>
        {deleting && (
          <motion.div
            className="sd-dialog-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="sd-dialog"
              initial={{ scale: 0.9 }}
              animate={{ scale: 1 }}
              role="dialog"
              aria-modal="true"
              aria-label={uiT("Eliminar fecha")}
            >
              <Trash2 size={32} />

              <h3>{uiT("¿Eliminar fecha especial?")}</h3>

              <p>{uiT("Se eliminará \"")}{deleting.title}{uiT("\" permanentemente.")}</p>

              {error && (
                <p className="sd-error">{error}</p>
              )}

              <div className="sd-dialog-actions">
                <button
                  disabled={busy}
                  onClick={() => setDeleting(null)}
                >{uiT("Cancelar")}</button>

                <button
                  className="sd-confirm-delete"
                  disabled={busy}
                  onClick={handleDelete}
                >
                  {busy ? uiT('Eliminando...') : uiT('Eliminar')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mensajes de confirmación */}

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast}
            className="success-toast"
            role="status"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
          >
            <CheckCircle2 size={21} />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
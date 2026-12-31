import { uiT } from "../services/i18n";
import LanguageSettings from './LanguageSettings';
import BackupManager from './BackupManager';
import UpdateCenter from './UpdateCenter';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  User, Palette, Heart, CalendarDays,
  Sun, Moon, Save, Check, GraduationCap,
  Bell, Volume2, Vibrate, Sunrise,
  HardDrive, ShieldCheck, ChevronRight, ArrowLeft, RefreshCw, Languages
} from 'lucide-react';

import { educationLevels } from '../services/profileService';
import StorageManager from './StorageManager';

import AccountSettings from './AccountSettings';

import {
  getAccountSession,
  subscribeToAccount
} from '../services/authService';

import '../styles/profile-settings.css';

const colors = [
  { name: uiT('Lavanda'), value: '#8b7cf6' },
  { name: uiT('Rosa'), value: '#f472b6' },
  { name: uiT('Azul'), value: '#60a5fa' },
  { name: uiT('Verde'), value: '#34d399' },
  { name: uiT('Dorado'), value: '#fbbf24' },
  { name: 'Coral', value: '#fb7185' },
  { name: uiT('Turquesa'), value: '#2dd4bf' },
  { name: uiT('Naranja'), value: '#fb923c' }
];

function ColorPicker({ value, onChange }) {
  return (
    <div className="ps-colors">
      {colors.map(color => (
        <button
          key={color.value}
          type="button"
          className={`ps-color ${value === color.value ? 'selected' : ''
            }`}
          style={{ '--swatch': color.value }}
          title={color.name}
          aria-label={color.name}
          aria-pressed={value === color.value}
          onClick={() => onChange(color.value)}
        >
          {value === color.value && <Check size={19} />}
        </button>
      ))}
    </div>
  );
}

export default function ProfileSettings({
  profile,
  theme,
  onToggleTheme,
  onNavigationLock,
  onSave,
  searchTarget,
  onSearchHandled
}) {
  const [form, setForm] = useState({ ...profile });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [activeSection, setActiveSection] = useState('menu');

  const [accountSession, setAccountSession] = useState(null);
  const [accountLoading, setAccountLoading] = useState(true);
  const [accountError, setAccountError] = useState(false);

  useEffect(() => {
    let active = true;
    let sessionChanged = false;

    const unsubscribe = subscribeToAccount(session => {
      if (!active) return;

      sessionChanged = true;
      setAccountSession(session);
      setAccountLoading(false);
      setAccountError(false);
    });

    getAccountSession()
      .then(session => {
        if (active && !sessionChanged) {
          setAccountSession(session);
        }
      })
      .catch(() => {
        if (active && !sessionChanged) {
          setAccountError(true);
        }
      })
      .finally(() => {
        if (active) {
          setAccountLoading(false);
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (
      searchTarget?.type !== 'backupReminder' ||
      searchTarget?.page !== 'settings' ||
      saving
    ) {
      return;
    }

    setActiveSection('backup');
    setError('');
    onSearchHandled?.();
  }, [searchTarget, onSearchHandled, saving]);

  useEffect(() => {
    if (searchTarget?.type !== 'jkSettingsSection' || searchTarget?.page !== 'settings' || saving) return;
    const section=searchTarget.section;
    if (!['account','backup','storage','personal','appearance','studies','special'].includes(section)) return;
    setActiveSection(section);
    setError('');
    onSearchHandled?.();
  }, [searchTarget, onSearchHandled, saving]);

  const settingsGroups = [
    {
      title: uiT('Cuenta y sincronización'),
      items: [
        {
          id: 'account',
          title: uiT('Mi cuenta'),
          description: accountLoading
            ? uiT("Comprobando sesión...")
            : accountError
              ? uiT("No se pudo comprobar la sesión")
              : accountSession
                ? uiT("Sesión iniciada · Administrar cuenta")
                : uiT("Inicia sesión o crea una cuenta"),
          icon: User,
          color: '#8b7cf6'
        }
      ]
    },
    {
      title: uiT('Personalización'),
      items: [
        { id: 'personal', title: uiT('Información personal'), description: uiT('Tu nombre y perfil'), icon: User, color: '#8b7cf6' },
        { id: 'appearance', title: uiT('Apariencia'), description: uiT('Colores y tema'), icon: Palette, color: '#34d399' },
        { id: 'special', title: uiT('Persona especial'), description: uiT('Tu espacio y aniversario'), icon: Heart, color: '#f472b6' },
        { id: 'studies', title: uiT('Mis estudios'), description: uiT('Preferencias académicas'), icon: GraduationCap, color: '#60a5fa' }
      ]
    },
    {
      title: uiT('Preferencias'),
      items: [
        { id: 'language', title: uiT('Idioma'), description: 'Español / English', icon: Languages, color: '#8b7cf6' },
        { id: 'updates', title: uiT('Actualizaciones'), description: uiT('Consulta si hay una nueva versión'), icon: RefreshCw, color: '#60a5fa' },
        { id: 'notifications', title: uiT('Notificaciones'), description: uiT('Sonido y vibración'), icon: Bell, color: '#fbbf24' },
        { id: 'summary', title: uiT('Resumen diario'), description: uiT('Visualización y recordatorios'), icon: Sunrise, color: '#fb923c' }
      ]
    },
    {
      title: uiT('Datos y almacenamiento'),
      items: [
        { id: 'storage', title: uiT('Almacenamiento'), description: uiT('Administra tus datos locales'), icon: HardDrive, color: '#2dd4bf' },
        { id: 'backup', title: uiT('Copias de seguridad'), description: uiT('Guarda o recupera una copia local cifrada'), icon: ShieldCheck, color: '#8b7cf6' },
        {
          id: 'backupReminder',
          title: uiT('Recordatorio de respaldo'),
          description: uiT('Protege tus datos cada semana'),
          icon: Bell,
          color: '#34d399'
        }
      ]
    }
  ];

  function update(field, value) {
    setForm(current => ({
      ...current,
      [field]: value
    }));
    setError('');
  }

  async function handleSave(event) {
    event.preventDefault();

    if (!form.name.trim()) {
      setError(uiT('Escribe tu nombre.'));
      return;
    }

    if (
      form.specialSectionEnabled &&
      !form.specialPersonName.trim()
    ) {
      setError(uiT('Escribe el nombre de tu persona especial.'));
      return;
    }

    if (form.studiesEnabled && !form.educationLevel) {
      setError(uiT('Selecciona tu nivel de estudios.'));
      return;
    }

    setSaving(true);
    setError('');

    try {
      await onSave({
        ...form,
        name: form.name.trim(),
        specialPersonName: form.specialPersonName.trim(),
        onboardingCompleted: true
      });
      setActiveSection('menu');
    } catch (err) {
      setError(uiT('No se pudieron guardar los cambios.'));
    } finally {
      setSaving(false);
    }
  }

  function goBack() {
    if (saving) return;
    if (!['storage', 'backup', 'account', 'updates', 'language'].includes(activeSection) && Object.keys(form).some(key => form[key] !== profile[key])) {
      if (!window.confirm(uiT('¿Regresar sin guardar los cambios?'))) return;
    }
    setForm({ ...profile });
    setError('');
    setActiveSection('menu');
  }

  if (activeSection === 'account') {
    return (
      <motion.div
        className="ps-container"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <button
          type="button"
          className="ps-back"
          onClick={goBack}
        >
          <ArrowLeft size={20} />{uiT("Volver a Ajustes")}</button>

        <AccountSettings
          personalProfile={profile}
          onSavePersonalProfile={onSave}
        />
      </motion.div>
    );
  }

  return (
    <motion.form
      className="ps-container"
      onSubmit={event => {
        if (activeSection === 'menu' || ['storage', 'backup', 'account', 'updates', 'language'].includes(activeSection) || saving) {
          event.preventDefault();
          return;
        }
        handleSave(event);
      }}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {activeSection !== 'menu' && (
        <button type="button" className="ps-back" onClick={goBack} disabled={saving}>
          <ArrowLeft size={20} />{uiT(" Volver a Ajustes")}</button>
      )}
      {activeSection === 'menu' && (
        <section className="ps-profile">
          <div
            className="ps-avatar"
            style={{ background: form.favoriteColor }}
          >
            {form.name.trim().charAt(0).toUpperCase() || 'U'}
          </div>

          <h2>{form.name || uiT('Tu perfil')}</h2>
          <p>{uiT("Tu espacio, a tu manera.")}</p>
        </section>
      )}

      {activeSection === 'menu' && (
        <div className="ps-menu">
          {settingsGroups.map(group => (
            <section
              className="ps-menu-group"
              key={group.title}
            >
              <h3 className="ps-menu-title">
                {group.title}
              </h3>

              <div className="ps-menu-card">
                {group.items.map(item => {
                  const Icon = item.icon;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="ps-menu-item"
                      onClick={() => {
                        setForm({ ...profile });
                        setError('');
                        setActiveSection(item.id);
                      }}
                    >
                      <div
                        className="ps-menu-icon"
                        style={{ '--item-color': item.color }}
                      >
                        <Icon size={22} />
                      </div>

                      <div className="ps-menu-info">
                        <strong>{item.title}</strong>
                        <span>{item.description}</span>
                      </div>

                      <ChevronRight
                        size={18}
                        className="ps-menu-arrow"
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {activeSection === 'updates' && <UpdateCenter />}
      {activeSection === 'language' && <LanguageSettings />}

      {activeSection === 'personal' && (
        <section className="ps-card">
          <div className="ps-heading">
            <User size={21} />
            <h3>{uiT("Información personal")}</h3>
          </div>

          <label className="ps-field">
            <span>{uiT("Tu nombre")}</span>
            <input
              required
              maxLength={40}
              value={form.name}
              onChange={e => update('name', e.target.value)}
              placeholder={uiT("Escribe tu nombre")}
            />
          </label>
        </section>
      )}

      {activeSection === 'appearance' && (
        <section className="ps-card">
          <div className="ps-heading">
            <Palette size={21} />
            <h3>{uiT("Apariencia")}</h3>
          </div>

          <p className="ps-description">{uiT("Elige el color que representa tu personalidad.")}</p>

          <ColorPicker
            value={form.favoriteColor}
            onChange={value => update('favoriteColor', value)}
          />

          <div className="ps-divider" />

          <div className="ps-option">
            <div>
              <strong>{uiT("Tema de la aplicación")}</strong>
              <p>{theme === 'dark' ? uiT('Modo oscuro') : uiT('Modo claro')}</p>
            </div>

            <button
              type="button"
              className="ps-theme-button"
              onClick={onToggleTheme}
              aria-label={uiT("Cambiar tema")}
            >
              {theme === 'dark'
                ? <Sun size={21} />
                : <Moon size={21} />}
            </button>
          </div>
        </section>
      )}

      {activeSection === 'special' && (
        <section className="ps-card">
          <div className="ps-heading ps-special-heading">
            <Heart size={21} />
            <h3>{uiT("Persona especial")}</h3>
          </div>

          <div className="ps-option">
            <div>
              <strong>{uiT("Activar espacio especial")}</strong>
              <p>{uiT("Un lugar para sus momentos y recuerdos.")}</p>
            </div>

            <button
              type="button"
              role="switch"
              aria-label={uiT("Activar espacio especial")}
              aria-checked={form.specialSectionEnabled}
              className={`ps-switch ${form.specialSectionEnabled ? 'active' : ''
                }`}
              onClick={() => {
                const enabled = !form.specialSectionEnabled;

                setForm(current => ({
                  ...current,
                  specialSectionEnabled: enabled,
                  hasSpecialPerson:
                    enabled || current.hasSpecialPerson
                }));
              }}
            >
              <span />
            </button>
          </div>

          {form.specialSectionEnabled && (
            <motion.div
              className="ps-special-fields"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <label className="ps-field">
                <span>{uiT("Nombre o apodo")}</span>
                <input
                  required
                  maxLength={40}
                  value={form.specialPersonName}
                  onChange={e =>
                    update('specialPersonName', e.target.value)
                  }
                  placeholder={uiT("¿Cómo le llamas?")}
                />
              </label>

              <span className="ps-field-title">{uiT("Su color favorito")}</span>

              <ColorPicker
                value={form.specialPersonColor}
                onChange={value =>
                  update('specialPersonColor', value)
                }
              />

              <label className="ps-field">
                <span>
                  <CalendarDays size={16} />{uiT("Fecha de aniversario")}</span>

                <input
                  type="date"
                  value={form.anniversaryDate || ''}
                  onChange={e =>
                    update('anniversaryDate', e.target.value)
                  }
                />

                <small>{uiT("Opcional. Una fecha para recordar.")}</small>
              </label>
            </motion.div>
          )}
        </section>
      )}

      {activeSection === 'studies' && (
        <section className="ps-card ps-studies-card">
          <div className="ps-heading">
            <GraduationCap size={21} />
            <h3>{uiT("Mis estudios")}</h3>
          </div>

          <div className="ps-option">
            <div>
              <strong>{uiT("Activar espacio académico")}</strong>
              <p>{uiT("Organiza tus clases, horarios y actividades.")}</p>
            </div>

            <button
              type="button"
              role="switch"
              aria-label={uiT("Activar espacio académico")}
              aria-checked={form.studiesEnabled}
              className={`ps-switch ${form.studiesEnabled ? 'active' : ''
                }`}
              onClick={() =>
                update('studiesEnabled', !form.studiesEnabled)
              }
            >
              <span />
            </button>
          </div>

          {form.studiesEnabled && (
            <motion.div
              className="ps-special-fields"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <label className="ps-field">
                <span>{uiT("Nivel de estudios")}</span>

                <select
                  value={form.educationLevel}
                  onChange={e =>
                    update('educationLevel', e.target.value)
                  }
                  required
                >
                  <option value="">{uiT("Seleccionar nivel")}</option>

                  {educationLevels.map(level => (
                    <option key={level.id} value={level.id}>
                      {level.label}
                    </option>
                  ))}
                </select>
              </label>
            </motion.div>
          )}

          <p className="ps-description">{uiT("Desactivar este espacio no eliminará tu información académica.")}</p>
        </section>
      )}

      {activeSection === 'notifications' && (
        <section className="ps-card ps-notifications-card">
          <div className="ps-heading">
            <Bell size={21} />
            <h3>{uiT("Notificaciones")}</h3>
          </div>

          <div className="ps-option">
            <div>
              <strong>
                <Volume2 size={17} />{uiT(" Sonido")}</strong>
              <p>{uiT("Reproducir sonido al recibir recordatorios.")}</p>
            </div>

            <button
              type="button"
              role="switch"
              aria-label={uiT("Activar sonido")}
              aria-checked={form.notificationSound}
              className={`ps-switch ${form.notificationSound ? 'active' : ''
                }`}
              onClick={() =>
                update('notificationSound', !form.notificationSound)
              }
            >
              <span />
            </button>
          </div>

          <div className="ps-divider" />

          <div className="ps-option">
            <div>
              <strong>
                <Vibrate size={17} />{uiT(" Vibración")}</strong>
              <p>{uiT("Vibrar al recibir una notificación.")}</p>
            </div>

            <button
              type="button"
              role="switch"
              aria-label={uiT("Activar vibración")}
              aria-checked={form.notificationVibration}
              className={`ps-switch ${form.notificationVibration ? 'active' : ''
                }`}
              onClick={() =>
                update(
                  'notificationVibration',
                  !form.notificationVibration
                )
              }
            >
              <span />
            </button>
          </div>

          <p className="ps-description">{uiT("Personaliza cómo deseas recibir tus recordatorios.")}</p>
        </section>
      )}

      {activeSection === 'summary' && (
        <section className="ps-card ps-summary-card">
          <div className="ps-heading">
            <Sunrise size={21} />
            <h3>{uiT("Resumen diario")}</h3>
          </div>

          <div className="ps-option">
            <div>
              <strong>{uiT("Mostrar resumen en Inicio")}</strong>
              <p>{uiT("Consulta tus actividades y progreso diario.")}</p>
            </div>

            <button
              type="button"
              role="switch"
              aria-label={uiT("Mostrar resumen diario")}
              aria-checked={form.dailySummaryEnabled !== false}
              className={`ps-switch ${form.dailySummaryEnabled !== false ? 'active' : ''
                }`}
              onClick={() =>
                update(
                  'dailySummaryEnabled',
                  form.dailySummaryEnabled === false
                )
              }
            >
              <span />
            </button>
          </div>

          <div className="ps-divider" />

          <div className="ps-option">
            <div>
              <strong>{uiT("Recordatorio diario")}</strong>
              <p>{uiT("Recibe una invitación para organizar tu día.")}</p>
            </div>

            <button
              type="button"
              role="switch"
              aria-label={uiT("Activar recordatorio diario")}
              aria-checked={!!form.dailySummaryNotificationEnabled}
              className={`ps-switch ${form.dailySummaryNotificationEnabled ? 'active' : ''
                }`}
              onClick={() =>
                update(
                  'dailySummaryNotificationEnabled',
                  !form.dailySummaryNotificationEnabled
                )
              }
            >
              <span />
            </button>
          </div>

          {form.dailySummaryNotificationEnabled && (
            <motion.div
              className="ps-special-fields"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <label className="ps-field">
                <span>{uiT("Hora del recordatorio")}</span>

                <input
                  type="time"
                  required
                  value={form.dailySummaryTime || '08:00'}
                  onChange={e =>
                    update('dailySummaryTime', e.target.value)
                  }
                />

                <small>{uiT("Elige cuándo deseas organizar tu día.")}</small>
              </label>
            </motion.div>
          )}

          <p className="ps-description">{uiT("Tu resumen se actualiza automáticamente según tus actividades y clases.")}</p>
        </section>
      )}

      {activeSection === 'backupReminder' && (
        <section className="ps-card ps-backup-reminder-card">
          <div className="ps-heading">
            <ShieldCheck size={21} />
            <h3>{uiT("Recordatorio de respaldo")}</h3>
          </div>

          <div className="ps-option">
            <div>
              <strong>{uiT("Recordatorio semanal")}</strong>
              <p>{uiT("Protege tus recuerdos en caso de pérdida o robo.")}</p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={!!form.backupReminderEnabled}
              className={`ps-switch ${form.backupReminderEnabled ? 'active' : ''}`}
              onClick={() =>
                update('backupReminderEnabled', !form.backupReminderEnabled)
              }
            >
              <span />
            </button>
          </div>

          {form.backupReminderEnabled && (
            <div className="ps-special-fields">
              <label className="ps-field">
                <span>{uiT("Día del recordatorio")}</span>
                <select
                  value={form.backupReminderDay ?? 0}
                  onChange={e =>
                    update('backupReminderDay', Number(e.target.value))
                  }
                >
                  <option value={0}>{uiT("Domingo")}</option>
                  <option value={1}>{uiT("Lunes")}</option>
                  <option value={2}>{uiT("Martes")}</option>
                  <option value={3}>{uiT("Miércoles")}</option>
                  <option value={4}>{uiT("Jueves")}</option>
                  <option value={5}>{uiT("Viernes")}</option>
                  <option value={6}>{uiT("Sábado")}</option>
                </select>
              </label>

              <label className="ps-field">
                <span>{uiT("Hora del recordatorio")}</span>
                <input
                  type="time"
                  required
                  value={form.backupReminderTime || '18:00'}
                  onChange={e =>
                    update('backupReminderTime', e.target.value)
                  }
                />
              </label>
            </div>
          )}

          <p className="ps-description">{uiT("The Time te recordará guardar una copia cifrada fuera de tu celular para proteger tu información.")}</p>
        </section>
      )}

      {activeSection === 'storage' && (
        <StorageManager />
      )}

      {activeSection === 'backup' && (
        <BackupManager theme={theme} onBusy={value => {
          setSaving(value);
          onNavigationLock?.(value);
        }} />
      )}

      {error && (
        <p className="ps-error" role="alert">
          {error}
        </p>
      )}

      {activeSection !== 'menu' && !['storage', 'backup', 'account', 'updates', 'language'].includes(activeSection) && (
        <button
          type="submit"
          className="primary-button full-button"
          disabled={saving}
        >
          <Save size={19} />
          {saving ? uiT('Guardando...') : uiT('Guardar cambios')}
        </button>
      )}

      <p className="ps-footer">{uiT("the time. · Tu tiempo, tus recuerdos, tu vida.")}</p>
    </motion.form>
  );
}
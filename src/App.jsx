import { uiT, uiFmt, uiLocale } from "./services/i18n";
import { syncAndroidBrandColor } from './services/androidBrandService';

import { Fragment, useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  House, CalendarDays, Mic, Heart, Settings,
  Bell, Search, Plus, Clock, StickyNote,
  GraduationCap, Sun, Moon, ChevronRight,
  CheckCircle2, CalendarClock, Sparkles,
  MapPin, ArrowLeft, Trash2, Repeat, BarChart3
} from 'lucide-react';

import { db } from './services/database';
import {
  createEvent,
  updateEvent,
  deleteEvent,
  completeEvent,
  reopenEvent,
  deleteMultipleEvents
} from './services/eventService';
import EventForm from './components/EventForm';
import AgendaCalendar from './components/AgendaCalendar';
import DeleteConfirmation from './components/DeleteConfirmation';
import BulkDeleteConfirmation from './components/BulkDeleteConfirmation';
import JKAssistant from './components/JKAssistant';

import Onboarding from './components/Onboarding';
import ProfileSettings from './components/ProfileSettings';
import { getProfile, saveProfile } from './services/profileService';
import Logo from './components/Logo';
import SplashScreen from './components/SplashScreen';
import SpecialPerson from './components/SpecialPerson';
import {
  syncAnniversaryNotifications
} from './services/anniversaryService';
import {
  syncAllSpecialDateNotifications
} from './services/specialDateService';
import AnniversaryCelebration from './components/AnniversaryCelebration';

import {
  calculateNextDate
} from './services/specialDateUtils';
import {
  syncAllLetterNotifications
} from './services/letterService';
import Notes from './components/Notes';
import University from './components/University';

import {
  syncAllScheduleNotifications
} from './services/scheduleNotificationService';

import {
  syncAllAcademicTaskNotifications
} from './services/academicTaskService';

import {
  syncNotificationHistory,
  initializeNotificationListeners
} from './services/notificationSyncService';

import NotificationCenter from './components/NotificationCenter';

import {
  getUnreadCount
} from './services/notificationCenterService';

import {
  refreshPendingNotificationChannels
} from './services/notificationGateway';

import {
  renewRecurringEvents,
  syncRecurringNotifications
} from './services/recurrenceService';

import GlobalSearch from './components/GlobalSearch';

import Statistics from './components/Statistics';

import { getActivityStatus } from './services/statisticsService';
import DailySummary from './components/DailySummary';

import {
  syncDailySummaryNotifications
} from './services/dailySummaryNotificationService';

import {
  syncBackupReminders
} from './services/backupReminderService';

import {
  syncAndroidWidget,
  getPendingWidgetTarget
} from './services/widgetService';

import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import {
  handleAccountCallback
} from './services/authService';

import {
  getAccountSession,
  subscribeToAccount,
  getLastKnownAccountId
} from './services/authService';

import {
  syncSharedNativeReminders
} from './services/sharedNativeReminderService';

import {
  syncPendingProfile
} from './services/profileSyncService';

import {
  isNetworkConnected,
  subscribeToNetwork
} from './services/networkService';

import {
  syncSharedNotificationInbox
} from './services/sharedNotificationCacheService';

import {
  initializeSharedPushListeners,
  syncSharedPushDevice,
  resolveSharedPushNotification
} from './services/sharedPushService';

import './App.css';

// THE_TIME_IOS_VISUAL_V1: preservar el diseño y navegación originales de Android.
const ttIosPwa = import.meta.env.VITE_THE_TIME_PWA === '1' &&
  (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const TTAppScroll = ttIosPwa ? 'div' : Fragment;


const navigation = [
  { id: 'home', label: uiT('Inicio'), icon: House },
  { id: 'calendar', label: uiT('Agenda'), icon: CalendarDays },
  { id: 'voice', label: uiT('Asistente'), icon: Mic },
  { id: 'notes', label: uiT('Notas'), icon: StickyNote },
  { id: 'settings', label: uiT('Ajustes'), icon: Settings },
];

const defaultModules = [
  { id: 'calendar', title: uiT('Mi agenda'), description: uiT('Organiza tu tiempo'), icon: CalendarDays, color: 'var(--primary)' },
  { id: 'dalia', title: 'Dalia', description: uiT('Detalles y momentos'), icon: Heart, color: '#f472b6' },
  { id: 'notes', title: uiT('Mis notas'), description: uiT('Guarda tus ideas'), icon: StickyNote, color: '#fbbf24' },
  {
    id: 'university',
    title: uiT('Mis estudios'),
    description: uiT('Clases, horarios y tareas'),
    icon: GraduationCap,
    color: '#60a5fa'
  },
  {
    id: 'statistics',
    title: uiT('Mis estadísticas'),
    description: uiT('Conoce tu progreso'),
    icon: BarChart3,
    color: '#34d399'
  },
];

const titles = {
  calendar: uiT('Mi agenda'),
  voice: 'Asistente de voz',
  notes: uiT('Mis notas'),
  settings: uiT('Configuración'),
  dalia: 'Dalia',
  university: uiT('Mis estudios'),
  search: uiT('Buscador'),
  statistics: uiT('Mis estadísticas'),
  notifications: uiT('Notificaciones'),
  create: uiT('Nueva actividad'),
  dailySummary: uiT('Mi resumen diario'),
};

const categories = {
  personal: { label: 'Personal', color: 'var(--primary)' },
  university: { label: uiT('Estudios'), color: '#60a5fa' },
  dalia: { label: uiT('Persona especial'), color: 'var(--special-accent)' },
  work: { label: uiT('Trabajo'), color: '#34d399' },
  other: { label: uiT('Otros'), color: '#fbbf24' }
};

function ActivityCard({
  event,
  onDelete,
  profile
}) {
  const category = event.category === 'dalia'
    ? {
      label: profile?.specialPersonName || 'Persona especial',
      color: 'var(--special-accent)'
    }
    : categories[event.category] || categories.other;

  const eventDate = new Date(
    `${event.date}T12:00:00`
  ).toLocaleDateString(uiLocale(), {
    day: 'numeric',
    month: 'short'
  });

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="activity-card"
    >
      <div
        className="activity-indicator"
        style={{ background: category.color }}
      />

      <div
        className="activity-icon"
        style={{
          color: category.color,
          background: `color-mix(in srgb, ${category.color} 13%, transparent)`
        }}
      >
        <CalendarDays size={23} />
      </div>

      <div className="activity-content">
        <span
          className="activity-category"
          style={{ color: category.color }}
        >
          {category.label}
        </span>

        <h3>{event.title}</h3>

        {event.description && (
          <p className="activity-description">
            {event.description}
          </p>
        )}

        <div className="activity-meta">
          {event.seriesId && (
            <span className="activity-recurring">
              <Repeat size={14} />{uiT("Recurrente")}</span>
          )}
          <span>
            <CalendarDays size={14} />
            {eventDate}
          </span>

          <span>
            <Clock size={14} />
            {event.time || uiT('Todo el día')}
            {event.endTime && ` - ${event.endTime}`}
          </span>

          {event.location && (
            <span>
              <MapPin size={14} />
              {event.location}
            </span>
          )}

          {event.reminders?.length > 0 && (
            <span>
              <Bell size={14} />
              {event.reminders.length}{uiT(" recordatorio(s)")}</span>
          )}
        </div>

        {event.status === 'completed' && (
          <span className="activity-completed">
            <CheckCircle2 size={14} />{uiT("Completada")}</span>
        )}
      </div>

      {onDelete && (
        <button
          type="button"
          className="activity-delete-button"
          aria-label={uiFmt("Eliminar {{0}}",(event.title))}
          title={uiT("Eliminar actividad")}
          onClick={() => onDelete(event.id)}
        >
          <Trash2 size={19} />
        </button>
      )}
    </motion.article>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [showAnniversary, setShowAnniversary] = useState(false);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const profileRetryRef = useRef(null);
  const [agendaTarget, setAgendaTarget] = useState(null);
  const [bulkDeleteEvents, setBulkDeleteEvents] = useState([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const [agendaView, setAgendaView] = useState({
    viewMode: 'calendar',
    activityFilter: 'all',
    dateRange: null
  });

  useEffect(() => {
    if (profileLoading) return;

    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 3800);

    return () => clearTimeout(timer);
  }, [profileLoading]);

  useEffect(() => {
    if (profileLoading || !profile?.onboardingCompleted) {
      return;
    }

    async function syncNotifications() {
      try {
        await syncAnniversaryNotifications(profile);
      } catch (error) {
        console.error(
          'Error al sincronizar aniversario:',
          error
        );
      }

      try {
        await syncAllSpecialDateNotifications(
          profile.hasSpecialPerson &&
          profile.specialSectionEnabled
        );
      } catch (error) {
        console.error(
          'Error al sincronizar fechas especiales:',
          error
        );
      }

      try {
        await syncAllLetterNotifications(
          profile.hasSpecialPerson &&
          profile.specialSectionEnabled
        );
      } catch (error) {
        console.error(
          'Error al sincronizar cartas:',
          error
        );
      }
    }

    void syncNotifications();

  }, [
    profileLoading,
    profile?.onboardingCompleted,
    profile?.hasSpecialPerson,
    profile?.specialSectionEnabled,
    profile?.anniversaryDate,
    profile?.specialPersonName
  ]);

  useEffect(() => {
    if (profileLoading || !profile?.onboardingCompleted) {
      return;
    }

    async function syncStudiesNotifications() {
      let hasErrors = false;

      for (const sync of [
        syncAllScheduleNotifications,
        syncAllAcademicTaskNotifications
      ]) {
        try {
          const results = await sync();

          if (results.some(item => item.status === 'error')) {
            hasErrors = true;
          }
        } catch (error) {
          console.error(
            'Error al sincronizar recordatorios académicos:',
            error
          );

          hasErrors = true;
        }
      }

      if (hasErrors) {
        setToast(
          uiT('Algunos recordatorios académicos no pudieron sincronizarse.')
        );
      }
    }

    void syncStudiesNotifications();

  }, [
    profileLoading,
    profile?.onboardingCompleted,
    profile?.studiesEnabled
  ]);

  useEffect(() => {
    if (!profile?.onboardingCompleted) return;
    void syncAndroidBrandColor(profile.favoriteColor).catch(error => {
      console.warn('No se pudo actualizar el icono de The Time:', error);
    });
  }, [profile?.onboardingCompleted, profile?.favoriteColor]);

  useEffect(() => {
    if (!profile) return;

    const root = document.documentElement;

    root.style.setProperty(
      '--accent',
      profile.favoriteColor || '#8b7cf6'
    );

    root.style.setProperty(
      '--special-accent',
      profile.specialPersonColor || '#f472b6'
    );
  }, [profile]);

  useEffect(() => {
    getProfile()
      .then(setProfile)
      .catch(error => {
        console.error(error);
        setProfileError('No se pudo cargar tu perfil.');
      })
      .finally(() => setProfileLoading(false));
  }, []);

  async function handleOnboardingComplete(data) {
    const savedProfile = await saveProfile(data);
    setProfile(savedProfile);
  }

  async function handleProfileSave(data) {
    const preferencesChanged =
      profile.notificationSound !== data.notificationSound ||
      profile.notificationVibration !== data.notificationVibration;

    const identityChanged =
      profile.name !== data.name ||
      profile.favoriteColor !== data.favoriteColor;

    let accountId = null;

    if (identityChanged) {
      try {
        const session = await getAccountSession();
        accountId = session?.user?.id || null;
      } catch (error) {
        accountId = getLastKnownAccountId();

        console.error(
          'No se pudo consultar la cuenta:',
          error
        );
      }
    }

    const savedProfile = await saveProfile(data, {
      accountId
    });

    setProfile(savedProfile);

    if (identityChanged && accountId) {
      void syncPendingProfile(accountId)
        .then(result => {
          if (
            result.status === 'pending' ||
            result.status === 'pending-changed'
          ) {
            profileRetryRef.current?.();
          }
        })
        .catch(error => {
          console.error(
            'Error al sincronizar el perfil:',
            error
          );

          profileRetryRef.current?.();
        });
    }

    if (preferencesChanged) {
      try {
        await refreshPendingNotificationChannels();
      } catch (error) {
        console.error(
          'Error al actualizar canales:',
          error
        );

        setToast(
          uiT('Perfil guardado, pero no se pudieron actualizar todos los recordatorios.')
        );

        return;
      }
    }

    setToast(uiT('Perfil actualizado correctamente'));
  }

  const [page, setPage] = useState('home');
  // THE_TIME_WIDGET_DICTATE_V2
  const [widgetVoiceRequest,setWidgetVoiceRequest]=useState(null);
  useEffect(()=>{if(page!=='voice')setWidgetVoiceRequest(null);},[page]);
  const [searchTarget, setSearchTarget] = useState(null);

  const [pendingNotification, setPendingNotification] =
    useState(null);

  async function openNotificationTarget(item) {
    if (navigationLocked) return;

    if (item.shared) {

      if (
        item.accountId !== getLastKnownAccountId()
      ) {
        setToast(uiT('La cuenta ha cambiado.'));
        return;
      }

      if (!profile?.specialSectionEnabled) {
        setToast(
          uiT('La sección especial está desactivada.')
        );
        return;
      }

      setSearchTarget({
        type: 'sharedNotification',
        page: 'dalia',
        id: item.sourceId,
        kind: item.kind,
        coupleId: item.coupleId,
        accountId: item.accountId,
        requestId: crypto.randomUUID()
      });

      navigateTo('dalia');

      return;
    }

    const targets = {
      event: {
        table: db.events,
        page: 'calendar'
      },
      note: {
        table: db.notes,
        page: 'notes'
      },
      schedule: {
        table: db.schedules,
        page: 'university'
      },
      specialDate: {
        table: db.specialDates,
        page: 'dalia'
      },
      letter: {
        table: db.letters,
        page: 'dalia'
      }
    };

    if (item.type === 'system') return;

    if (item.type === 'dailySummary') {
      navigateTo('dailySummary');
      return;
    }

    if (item.type === 'backupReminder') {
      setSearchTarget({
        type: 'backupReminder',
        page: 'settings'
      });

      navigateTo('settings');
      return;
    }

    if (item.type === 'anniversary') {
      if (!profile?.specialSectionEnabled) {
        setToast(uiT('La sección especial está desactivada'));
        return;
      }

      navigateTo('dalia');
      return;
    }

    const target = targets[item.type];

    if (!target) return;

    const record = await target.table.get(
      Number(item.sourceId)
    );

    if (!record) {
      setToast(uiT('Este registro ya no está disponible'));
      return;
    }

    if (item.type === 'event' && record.archivedAt) {
      setToast(
        uiT('Esta actividad está archivada. Puedes restaurarla desde Almacenamiento.')
      );
      return;
    }

    let type = item.type;
    let id = record.id;
    let targetPage = target.page;

    if (
      item.type === 'event' &&
      record.source === 'academicTask'
    ) {
      type = 'academicTask';
      id = record.academicTaskId;
      targetPage = 'university';
    }

    if (
      targetPage === 'university' &&
      !profile?.studiesEnabled
    ) {
      setToast(uiT('La sección de estudios está desactivada'));
      return;
    }

    if (targetPage === 'university') {
      let cycleId = record.cycleId;

      if (type === 'academicTask') {
        const task = await db.academicTasks.get(
          Number(id)
        );

        if (!task) {
          setToast(uiT('La actividad académica ya no está disponible.'));
          return;
        }

        cycleId = task.cycleId;
      }

      const cycle = await db.cycles.get(
        Number(cycleId)
      );

      if (!cycle) {
        setToast(uiT('El ciclo académico ya no está disponible.'));
        return;
      }

      if (cycle.archivedAt) {
        setToast(
          uiT('Este ciclo está archivado. Puedes restaurarlo desde Almacenamiento.')
        );
        return;
      }
    }

    if (
      targetPage === 'dalia' &&
      !profile?.specialSectionEnabled
    ) {
      setToast(uiT('La sección especial está desactivada'));
      return;
    }

    setSearchTarget({
      type,
      id,
      page: targetPage
    });

    navigateTo(targetPage);
  }

  const [
    notificationAccountId,
    setNotificationAccountId
  ] = useState(null);

  const [
    notificationAccountReady,
    setNotificationAccountReady
  ] = useState(false);

  useEffect(() => {
    let active = true;
    let revision = 0;

    const unsubscribe = subscribeToAccount(
      (session, event) => {
        revision++;

        if (!active) return;

        setNotificationAccountId(
          event === 'SIGNED_OUT'
            ? null
            : session?.user?.id || null
        );
        setNotificationAccountReady(true);
      }
    );

    const initialRevision = revision;

    getAccountSession()
      .then(session => {
        if (
          active &&
          revision === initialRevision
        ) {
          setNotificationAccountId(
            session?.user?.id || null
          );
          setNotificationAccountReady(true);
        }
      })
      .catch(console.error);

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);


  useEffect(() => {
    if (!notificationAccountId) return;

    let active = true;
    let running = false;

    async function refreshSharedNotifications() {
      if (
        !active ||
        running ||
        document.visibilityState === 'hidden'
      ) {
        return;
      }

      running = true;

      try {
        await syncSharedNotificationInbox(
          notificationAccountId
        );

      } catch (error) {
        console.warn(
          'No se pudieron sincronizar los avisos compartidos.',
          error
        );

      } finally {
        running = false;
      }
    }

    const unsubscribe = subscribeToNetwork(
      connected => {
        if (connected) {
          void refreshSharedNotifications();
        }
      }
    );

    const interval = window.setInterval(
      refreshSharedNotifications,
      20000
    );

    document.addEventListener(
      'visibilitychange',
      refreshSharedNotifications
    );

    void refreshSharedNotifications();

    return () => {
      active = false;
      unsubscribe();

      window.clearInterval(interval);

      document.removeEventListener(
        'visibilitychange',
        refreshSharedNotifications
      );
    };
  }, [notificationAccountId]);

  useEffect(() => {
    if (
      !Capacitor.isNativePlatform() ||
      !notificationAccountReady ||
      profileLoading
    ) {
      return;
    }

    const enabled = Boolean(
      notificationAccountId &&
      profile?.onboardingCompleted &&
      profile?.specialSectionEnabled
    );

    let active = true;
    let running = false;
    let repeat = false;

    async function refreshReminders() {
      if (!active) return;

      if (
        enabled &&
        document.visibilityState === 'hidden'
      ) {
        return;
      }

      if (running) {
        repeat = true;
        return;
      }

      running = true;

      try {
        await syncSharedNativeReminders({
          accountId: notificationAccountId,
          enabled
        });

      } catch (error) {
        console.warn(
          'No se pudieron actualizar los recordatorios compartidos:',
          error
        );

      } finally {
        running = false;

        if (active && repeat) {
          repeat = false;
          void refreshReminders();
        }
      }
    }

    void refreshReminders();

    if (!enabled) {
      return () => {
        active = false;
      };
    }

    const unsubscribe = subscribeToNetwork(
      connected => {
        if (connected) {
          void refreshReminders();
        }
      }
    );

    const interval = window.setInterval(
      refreshReminders,
      90000
    );

    document.addEventListener(
      'visibilitychange',
      refreshReminders
    );

    window.addEventListener(
      'thetime:shared-reminders-changed',
      refreshReminders
    );

    return () => {
      active = false;

      unsubscribe();

      window.clearInterval(interval);

      document.removeEventListener(
        'visibilitychange',
        refreshReminders
      );

      window.removeEventListener(
        'thetime:shared-reminders-changed',
        refreshReminders
      );
    };

  }, [
    notificationAccountId,
    notificationAccountReady,
    profileLoading,
    profile?.onboardingCompleted,
    profile?.specialSectionEnabled
  ]);

  const [sharedPushReady, setSharedPushReady] =
    useState(false);

  const [pendingSharedPush, setPendingSharedPush] =
    useState(null);

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;

    let active = true;
    let remove;
    const seen = new Set();

    initializeSharedPushListeners({
      onReceive(id) {
        const accountId = getLastKnownAccountId();
        const key = `${accountId}:${id}`;

        if (!accountId || seen.has(key)) return;

        if (seen.size >= 200) seen.clear();

        seen.add(key);

        resolveSharedPushNotification(id, accountId)
          .then(item => {
            if (
              active &&
              item &&
              !item.read &&
              getLastKnownAccountId() === accountId
            ) {
              setToast(
                item.body ||
                item.title ||
                uiT('Tienes una nueva notificación.')
              );
            }
          })
          .catch(() => {
            seen.delete(key);
          });
      },

      onAction(id) {
        if (active) setPendingSharedPush(id);
      }
    })
      .then(cleanup => {
        if (!active) {
          void cleanup();
          return;
        }

        remove = cleanup;
        setSharedPushReady(true);
      })
      .catch(() => {
        console.warn('Notificaciones push no disponibles.');
      });

    return () => {
      active = false;

      if (remove) void remove();
    };
  }, []);

  useEffect(() => {
    if (
      !sharedPushReady ||
      !notificationAccountReady ||
      profileLoading
    ) {
      return;
    }

    let active = true;
    let running = false;

    function refresh() {
      if (
        !active ||
        running ||
        document.visibilityState === 'hidden'
      ) {
        return;
      }

      running = true;

      syncSharedPushDevice()
        .catch(() => {
          console.warn('Sincronización push pendiente.');
        })
        .finally(() => {
          running = false;
        });
    }

    const unsubscribe = subscribeToNetwork(
      connected => {
        if (connected) refresh();
      }
    );

    const timer = window.setInterval(refresh, 90000);

    document.addEventListener(
      'visibilitychange',
      refresh
    );

    window.addEventListener(
      'thetime:shared-push-changed',
      refresh
    );

    refresh();

    return () => {
      active = false;

      unsubscribe();
      window.clearInterval(timer);

      document.removeEventListener(
        'visibilitychange',
        refresh
      );

      window.removeEventListener(
        'thetime:shared-push-changed',
        refresh
      );
    };
  }, [
    sharedPushReady,
    notificationAccountReady,
    notificationAccountId,
    profileLoading,
    profile?.onboardingCompleted,
    profile?.specialSectionEnabled
  ]);

  const notificationCount = useLiveQuery(
    async () => ({
      accountId: notificationAccountId,

      count: await getUnreadCount(
        notificationAccountId
      )
    }),

    [notificationAccountId]
  );

  const unreadNotifications =
    notificationCount?.accountId ===
      notificationAccountId
      ? notificationCount.count
      : 0;

  useEffect(() => {
    let disposed = false;
    let cleanup;

    async function initialize() {
      try {
        const removeListeners =
          await initializeNotificationListeners(item => {
            if (!disposed) {
              setPendingNotification(item);
            }
          });

        if (disposed) {
          await removeListeners();
          return;
        }

        cleanup = removeListeners;

        await syncNotificationHistory();

      } catch (error) {
        console.error(
          'Error al sincronizar notificaciones:',
          error
        );
      }
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        syncNotificationHistory().catch(console.error);
      }
    }

    void initialize();

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    );

    return () => {
      disposed = true;

      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      );

      if (cleanup) {
        void cleanup();
      }
    };
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState('all');
  const universityBackRef = useRef(null);
  const [navigationLocked, setNavigationLocked] = useState(false);

  function handleJKNavigate(target) {
    if (navigationLocked || !target || !['home','calendar','notes','university','dalia','statistics','notifications','dailySummary','settings'].includes(target.page)) return false;
    if (target.page === 'university' && !profile?.studiesEnabled) return false;
    if (target.page === 'dalia' && (!profile?.hasSpecialPerson || !profile?.specialSectionEnabled)) return false;
    if (target.page === 'settings' && target.section) {
      if (!['account','backup','storage','personal','appearance','studies','special'].includes(target.section)) return false;
      setSearchTarget({ type: 'jkSettingsSection', page: 'settings', section: target.section });
    } else if (target.page === 'university' && target.section === 'import') {
      setSearchTarget({ type: 'jkAcademicImport', page: 'university' });
    } else if (target.page === 'dalia' && target.mode) {
      if (!['personal','shared'].includes(target.mode)) return false;
      if (target.space && !['moments','wishes','dates','letters'].includes(target.space)) return false;
      setSearchTarget({ type: 'jkSpecialNavigation', page: 'dalia', mode: target.mode, space: target.space || null });
    } else {
      setSearchTarget(null);
    }
    navigateTo(target.page);
    return true;
  }

  function navigateTo(targetPage) {
    if (navigationLocked) return;

    setPage(targetPage);
  }

  function handleOpenStatisticsActivities(target) {
    if (navigationLocked) return;

    setAgendaTarget(target);
    navigateTo('calendar');
  }

  const [returnPage, setReturnPage] = useState('home');
  const [toast, setToast] = useState('');

  useEffect(() => {
    let active = true;
    let running = false;
    let retryTimer = null;

    const RETRY_DELAY = 30000;

    function clearRetryTimer() {
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    }

    function scheduleRetry() {
      if (
        !active ||
        retryTimer !== null ||
        document.visibilityState !== 'visible'
      ) return;

      retryTimer = setTimeout(() => {
        retryTimer = null;

        if (active) {
          void retryProfileSync();
        }
      }, RETRY_DELAY);
    }

    async function retryProfileSync() {
      if (!active || running) return;

      if (document.visibilityState !== 'visible') {
        return;
      }

      clearRetryTimer();
      running = true;

      try {
        const connected = await isNetworkConnected();

        if (!active || !connected) return;

        const session = await getAccountSession();

        if (!active || !session?.user?.id) return;

        const result = await syncPendingProfile(
          session.user.id
        );

        if (
          active &&
          (
            result.status === 'pending' ||
            result.status === 'pending-changed'
          )
        ) {
          scheduleRetry();
        }

      } catch (error) {
        console.error(
          'Error al recuperar la sincronización:',
          error
        );

        scheduleRetry();

      } finally {
        running = false;
      }
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        void retryProfileSync();
      } else {
        clearRetryTimer();
      }
    }

    const unsubscribe = subscribeToAccount(
      (session, event) => {
        if (event === 'SIGNED_OUT') {
          clearRetryTimer();
        }

        if (
          session?.user?.id &&
          (
            event === 'SIGNED_IN' ||
            event === 'INITIAL_SESSION'
          )
        ) {
          setTimeout(() => {
            if (active) {
              void retryProfileSync();
            }
          }, 0);
        }
      }
    );

    const unsubscribeNetwork = subscribeToNetwork(
      connected => {
        if (!active) return;

        if (connected) {
          void retryProfileSync();
        } else {
          clearRetryTimer();
        }
      }
    );

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    );

    profileRetryRef.current = scheduleRetry;

    void retryProfileSync();

    return () => {
      active = false;

      profileRetryRef.current = null;

      clearRetryTimer();

      unsubscribe();

      unsubscribeNetwork();

      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      );
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    let listener = null;

    const processedUrls = new Set();

    async function processAuthUrl(url) {
      if (!url || disposed || processedUrls.has(url)) {
        return;
      }

      processedUrls.add(url);

      try {
        const handled = await handleAccountCallback(url);

        if (handled && !disposed) {
          setToast(uiT('Cuenta confirmada correctamente'));
        }
      } catch {
        if (!disposed) {
          setToast(
            uiT('No se pudo confirmar la cuenta. Revisa el enlace.')
          );
        }
      } finally {
        if (
          !Capacitor.isNativePlatform() &&
          window.location.href === url
        ) {
          window.history.replaceState(
            null,
            '',
            window.location.pathname
          );
        }
      }
    }

    async function initializeAuthLinks() {
      if (!Capacitor.isNativePlatform()) {
        await processAuthUrl(window.location.href);
        return;
      }

      const handle = await CapacitorApp.addListener(
        'appUrlOpen',
        ({ url }) => {
          void processAuthUrl(url);
        }
      );

      if (disposed) {
        await handle.remove();
        return;
      }

      listener = handle;

      const launch = await CapacitorApp.getLaunchUrl();

      if (launch?.url) {
        await processAuthUrl(launch.url);
      }
    }

    initializeAuthLinks().catch(() => {
      if (!disposed) {
        setToast(
          uiT('No se pudieron preparar los enlaces de autenticación.')
        );
      }
    });

    return () => {
      disposed = true;

      if (listener) {
        void listener.remove();
      }
    };
  }, []);

  const [editingEvent, setEditingEvent] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [eventToDelete, setEventToDelete] = useState(null);

  useEffect(() => {
    if (
      !pendingNotification ||
      profileLoading ||
      showSplash ||
      !profile?.onboardingCompleted ||
      (
        pendingNotification?.shared &&
        !notificationAccountReady
      ) ||
      navigationLocked
    ) {
      return;
    }

    const item = pendingNotification;

    setPendingNotification(null);

    openNotificationTarget(item).catch(error => {
      console.error(error);
      setToast(uiT('No se pudo abrir la notificación.'));
    });

  }, [
    pendingNotification,
    profileLoading,
    notificationAccountReady,
    showSplash,
    profile,
    navigationLocked
  ]);

  useEffect(() => {
    if (
      !pendingSharedPush ||
      !notificationAccountReady ||
      profileLoading ||
      showSplash ||
      !profile?.onboardingCompleted ||
      navigationLocked
    ) {
      return;
    }

    const id = pendingSharedPush;
    let active = true;

    if (
      !notificationAccountId ||
      !profile?.specialSectionEnabled
    ) {
      setPendingSharedPush(null);
      setToast(uiT('Nuestro espacio no está disponible.'));
      return;
    }

    resolveSharedPushNotification(
      id,
      notificationAccountId,
      { markRead: true }
    )
      .then(item => {
        if (!active) return;

        setPendingSharedPush(current =>
          current === id ? null : current
        );

        if (item) {
          setPendingNotification(item);
        } else {
          setToast(
            uiT('La notificación ya no está disponible.')
          );
        }
      })
      .catch(() => {
        if (!active) return;

        setPendingSharedPush(null);
        setToast(
          uiT('No se pudo abrir la notificación.')
        );
      });

    return () => {
      active = false;
    };
  }, [
    pendingSharedPush,
    notificationAccountReady,
    notificationAccountId,
    profileLoading,
    showSplash,
    profile,
    navigationLocked
  ]);

  const [theme, setTheme] = useState(
    () => localStorage.getItem('thetime-theme') || 'dark'
  );

  const [now, setNow] = useState(new Date());

  const allEvents = useLiveQuery(
    () => db.events.toArray(),
    [],
    []
  );

  const events = allEvents.filter(event =>
    !event.archivedAt &&
    (
      profile?.studiesEnabled ||
      event.source !== 'academicTask'
    )
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.colorScheme = theme;
    localStorage.setItem('thetime-theme', theme);
  }, [theme]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;

    const timer = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (ttIosPwa) {
      const scroller = document.querySelector('.tt-app-scroll');
      if (scroller) scroller.scrollTop = 0;
      else window.scrollTo(0, 0);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [page]);

  const hour = now.getHours();

  const greeting = hour < 12
    ? uiT('Buenos días')
    : hour < 19
      ? uiT('Buenas tardes')
      : uiT('Buenas noches');

  const date = now.toLocaleDateString(uiLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });

  const time = now.toLocaleTimeString(uiLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-');

  useEffect(() => {
    if (profileLoading || !profile?.onboardingCompleted) return;

    let running = false;

    const updateWidget = async () => {
      if (running) return;

      running = true;

      try {
        await syncAndroidWidget(profile);
      } catch (error) {
        console.error('Error al actualizar el widget:', error);
      } finally {
        running = false;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        updateWidget();
      }
    };

    updateWidget();

    const interval = setInterval(updateWidget, 30000);

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    );

    return () => {
      clearInterval(interval);

      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      );
    };

  }, [profileLoading, profile, allEvents, today, theme]);

  useEffect(() => {
    if (
      profileLoading ||
      showSplash ||
      !profile?.onboardingCompleted ||
      navigationLocked
    ) return;

    let running = false;

    const checkWidgetTarget = async () => {
      if (running) return;
      if (document.visibilityState !== 'visible') return;

      running = true;

      try {
        const target = await getPendingWidgetTarget();

        if (target === 'create') {
          setEditingEvent(null);
          setSelectedDate(null);
          setReturnPage('home');

          navigateTo('create');

        } else if (target === 'calendar') {
          setSearchTarget(null);
          setAgendaTarget(null);

          setAgendaView({
            viewMode: 'calendar',
            activityFilter: 'all',
            dateRange: null
          });

          navigateTo('calendar');

        } else if (target === 'voice-mic') {
          setWidgetVoiceRequest(Date.now());
          navigateTo('voice');
        } else if (target === 'voice') {
          navigateTo('voice');
        } else if (target === 'home') {
          navigateTo('home');
        }

      } catch (error) {
        console.error('Error al abrir acceso del widget:', error);
      } finally {
        running = false;
      }
    };

    checkWidgetTarget();
    let widgetListenerActive = true;
    let widgetResumeHandle;
    if (Capacitor.getPlatform() === 'android') {
      CapacitorApp.addListener('appStateChange', ({isActive}) => {
        if(widgetListenerActive && isActive) void checkWidgetTarget();
      }).then(handle => {
        if(widgetListenerActive) widgetResumeHandle = handle;
        else void handle.remove();
      }).catch(() => {});
    }

    document.addEventListener(
      'visibilitychange',
      checkWidgetTarget
    );

    window.addEventListener(
      'focus',
      checkWidgetTarget
    );

    return () => {
      widgetListenerActive = false;
      if(widgetResumeHandle) void widgetResumeHandle.remove().catch(() => {});
      document.removeEventListener(
        'visibilitychange',
        checkWidgetTarget
      );

      window.removeEventListener(
        'focus',
        checkWidgetTarget
      );
    };

  }, [
    profileLoading,
    showSplash,
    profile?.onboardingCompleted,
    navigationLocked
  ]);

  useEffect(() => {
    if (profileLoading || !profile?.onboardingCompleted) {
      return;
    }

    let running = false;
    let disposed = false;

    async function synchronizeDailySummary() {
      if (running || disposed) return;

      running = true;

      try {
        await syncDailySummaryNotifications(profile);
      } catch (error) {
        console.error(
          'Error al sincronizar resumen diario:',
          error
        );

        if (!disposed) {
          setToast(
            error.message ||
            uiT('No se pudo programar el resumen diario.')
          );
        }
      } finally {
        running = false;
      }
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        void synchronizeDailySummary();
      }
    }

    void synchronizeDailySummary();

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    );

    return () => {
      disposed = true;

      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      );
    };

  }, [
    profileLoading,
    profile?.onboardingCompleted,
    profile?.dailySummaryNotificationEnabled,
    profile?.dailySummaryTime,
    profile?.name,
    today
  ]);

  useEffect(() => {
    if (profileLoading || !profile?.onboardingCompleted) {
      return;
    }

    function synchronizeBackup() {
      syncBackupReminders(profile).catch(error => {
        console.error(
          'Error al sincronizar avisos de respaldo:',
          error
        );
      });
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        synchronizeBackup();
      }
    }

    synchronizeBackup();

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    );

    return () => {
      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      );
    };

  }, [
    profileLoading,
    profile?.onboardingCompleted,
    profile?.backupReminderEnabled,
    profile?.backupReminderDay,
    profile?.backupReminderTime,
    profile?.name,
    today
  ]);

  useEffect(() => {
    if (profileLoading || !profile?.onboardingCompleted) {
      return;
    }

    let running = false;

    async function synchronizeRecurring() {
      if (running) return;

      running = true;

      try {
        await renewRecurringEvents();
        await syncRecurringNotifications();
      } catch (error) {
        console.error(
          'Error al sincronizar actividades recurrentes:',
          error
        );
      } finally {
        running = false;
      }
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        void synchronizeRecurring();
      }
    }

    void synchronizeRecurring();

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    );

    return () => {
      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      );
    };

  }, [
    profileLoading,
    profile?.onboardingCompleted,
    today
  ]);

  useEffect(() => {
    if (
      profileLoading ||
      showSplash ||
      !profile?.onboardingCompleted ||
      !profile?.hasSpecialPerson ||
      !profile?.specialSectionEnabled ||
      !profile?.anniversaryDate
    ) {
      setShowAnniversary(false);
      return;
    }

    const anniversary = calculateNextDate(
      profile.anniversaryDate,
      true
    );

    const startYear = Number(
      profile.anniversaryDate.split('-')[0]
    );

    const currentYear = Number(today.split('-')[0]);

    if (!anniversary.isToday || currentYear <= startYear) {
      setShowAnniversary(false);
      return;
    }

    const celebrationKey =
      `thetime-anniversary-${profile.anniversaryDate}-${today}`;

    if (localStorage.getItem(celebrationKey)) {
      return;
    }

    setShowAnniversary(true);

  }, [profileLoading, showSplash, profile, today]);

  function closeAnniversary() {
    const celebrationKey =
      `thetime-anniversary-${profile.anniversaryDate}-${today}`;

    localStorage.setItem(celebrationKey, 'true');

    setShowAnniversary(false);
  }

  const pendingEvents = events.filter(
    event => getActivityStatus(event, now) === 'pending'
  );

  const completedEvents = events.filter(
    event => event.status === 'completed'
  );

  const sortedEvents = [...events].sort((a, b) =>
    `${a.date}T${a.time || '00:00'}`.localeCompare(
      `${b.date}T${b.time || '00:00'}`
    )
  );

  const upcomingEvents = sortedEvents.filter(
    event =>
      event.status === 'pending' &&
      (
        event.date > today ||
        (
          event.date === today &&
          (!event.time || (event.endTime || event.time) >= time)
        )
      )
  );

  function toggleTheme() {
    setTheme(current => current === 'dark' ? 'light' : 'dark');
  }

  function openCreate(date) {
    setEditingEvent(null);
    setSelectedDate(typeof date === 'string' ? date : null);
    setReturnPage(page);
    setPage('create');
  }

  function openEdit(event) {
    setEditingEvent(event);
    setSelectedDate(event.date);
    setReturnPage(page);
    setPage('create');
  }

  async function handleCreateEvent(data, scope = 'single') {
    if (editingEvent) {
      await updateEvent(editingEvent.id, data, scope);
      setToast(uiT('Actividad actualizada correctamente'));
    } else {
      await createEvent(data);
      setToast(uiT('Actividad guardada correctamente'));
    }

    setEditingEvent(null);
    setSelectedDate(null);
    setPage(returnPage);
  }

  async function handleCompleteEvent(id) {
    try {
      await completeEvent(id);
      setToast(uiT('Actividad completada correctamente'));
    } catch (error) {
      console.error(error);
      setToast(uiT('No se pudo completar la actividad'));
    }
  }

  function handleDeleteEvent(id) {
    const event = events.find(
      item => Number(item.id) === Number(id)
    );

    if (event) {
      setEventToDelete(event);
    }
  }

  async function confirmDeleteEvent(scope = 'single') {
    if (!eventToDelete) return;

    try {
      await deleteEvent(eventToDelete.id, scope);

      setEventToDelete(null);

      setToast(
        eventToDelete.seriesId && scope === 'all'
          ? uiT('Serie eliminada correctamente')
          : scope === 'future'
            ? uiT('Repeticiones eliminadas correctamente')
            : uiT('Actividad eliminada correctamente')
      );
    } catch (error) {
      console.error(error);
      setToast(uiT('No se pudo eliminar la actividad'));
    }
  }

  function handleBulkDeleteEvents(ids) {
    if (bulkDeleting || eventToDelete) return;

    const selectedIds = new Set(ids.map(Number));

    const selected = events.filter(event =>
      selectedIds.has(Number(event.id))
    );

    if (!selected.length) return;

    setBulkDeleteEvents(selected);
  }

  async function confirmBulkDeleteEvents() {
    if (bulkDeleting || !bulkDeleteEvents.length) return;

    setBulkDeleting(true);

    try {
      const ids = bulkDeleteEvents.map(event => event.id);

      const result = await deleteMultipleEvents(ids);

      setBulkDeleteEvents([]);

      if (result.failed.length > 0) {
        setToast(
          uiFmt("{{0}} eliminadas. ",(result.deleted.length)) +
          uiFmt("{{0}} no pudieron eliminarse.",(result.failed.length))
        );
      } else {
        setToast(
          uiFmt("{{0}} actividades eliminadas correctamente",(result.deleted.length))
        );
      }
    } catch (error) {
      console.error(error);

      setToast(
        uiT('No se pudo completar la eliminación múltiple.')
      );
    } finally {
      setBulkDeleting(false);
    }
  }

  async function handleReopenEvent(id) {
    try {
      await reopenEvent(id);
      setToast(uiT('Actividad marcada como pendiente'));
    } catch (error) {
      console.error(error);
      setToast(uiT('No se pudo reabrir la actividad'));
    }
  }

  const modules = defaultModules
    .filter(module => {
      if (module.id === 'dalia') {
        return profile?.specialSectionEnabled;
      }

      if (module.id === 'university') {
        return profile?.studiesEnabled;
      }

      return true;
    })
    .map(module =>
      module.id === 'dalia'
        ? {
          ...module,
          title: profile?.specialPersonName,
          color: profile?.specialPersonColor
        }
        : module
    );

  if (profileLoading) {
    return <SplashScreen ready={false} />;
  }

  if (profileError) {
    return (
      <div className="ob-screen">
        <div className="ob-main">
          <div className="ob-content">
            <h1>{uiT("Algo salió mal")}</h1>
            <p>{profileError}</p>
            <button
              className="ob-primary"
              onClick={() => window.location.reload()}
            >{uiT("Reintentar")}</button>
          </div>
        </div>
      </div>
    );
  }

  if (showSplash) {
    return <SplashScreen ready={true} />;
  }

  if (!profile?.onboardingCompleted) {
    return (
      <Onboarding
        onComplete={handleOnboardingComplete}
      />
    );
  }

  return (
    <div className="app-shell">

      <TTAppScroll {...(ttIosPwa ? {className: 'tt-app-scroll'} : {})}>
      <header className="app-header">
        <button className="brand" onClick={() => navigateTo('home')} disabled={navigationLocked}>
          <Logo size={44} />
          <span>the time<span className="brand-dot">.</span></span>
        </button>

        <div className="header-actions">
          <button
            className="icon-button"
            aria-label={uiT("Buscar")}
            onClick={() => navigateTo('search')}
            disabled={navigationLocked}
          >
            <Search size={21} />
          </button>

          <button
            className="icon-button notification-bell-button"
            aria-label={uiFmt("Notificaciones: {{0}} sin leer",(unreadNotifications))}
            onClick={() => navigateTo('notifications')}
            disabled={navigationLocked}
          >
            <Bell size={21} />

            {unreadNotifications > 0 && (
              <span className="notification-bell-count">
                {unreadNotifications > 99
                  ? '99+'
                  : unreadNotifications}
              </span>
            )}
          </button>

          <button
            className="icon-button"
            aria-label={uiT("Cambiar tema")}
            onClick={toggleTheme}
          >
            {theme === 'dark'
              ? <Sun size={21} />
              : <Moon size={21} />}
          </button>
        </div>
      </header>

      <main className="app-content">
        <AnimatePresence mode={ttIosPwa ? 'sync' : 'wait'}>
          <motion.div
            key={page}
            initial={ttIosPwa ? false : { opacity: 0, y: 12 }}
            animate={ttIosPwa ? undefined : { opacity: 1, y: 0 }}
            exit={ttIosPwa ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: ttIosPwa ? 0 : 0.2 }}
          >
            {page === 'home' ? (
              <>
                <section className="welcome">
                  <p className="date-label">{date}</p>
                  <h1>{greeting}, {profile.name}<span>.</span></h1>
                  <p>{uiT("Tu tiempo, tus recuerdos, tu vida.")}</p>
                </section>

                <section className="hero-card">
                  <div className="hero-decoration" />

                  <div className="hero-content">
                    <span className="hero-label">
                      <Sparkles size={15} />{uiT("TU ESPACIO PERSONAL")}</span>

                    <h2>{time}</h2>
                    <p>{uiT("¿Qué necesitas recordar hoy?")}</p>

                    <button
                      className="hero-button"
                      onClick={() => setPage('voice')}
                    >
                      <Mic size={19} />{uiT("Hablar con The Time")}</button>
                  </div>
                </section>

                {profile.dailySummaryEnabled !== false && (
                  <DailySummary
                    profile={profile}
                    onOpenActivities={handleOpenStatisticsActivities}
                    onOpenStudies={() => navigateTo('university')}
                  />
                )}

                <section className="stats-grid">
                  <div className="stat-card">
                    <CalendarClock size={23} color="var(--primary)" />
                    <strong>{pendingEvents.length}</strong>
                    <span>{uiT("Pendientes")}</span>
                  </div>

                  <div className="stat-card">
                    <CheckCircle2 size={23} color="#4ade80" />
                    <strong>{completedEvents.length}</strong>
                    <span>{uiT("Completadas")}</span>
                  </div>
                </section>

                <section className="section">
                  <div className="section-heading">
                    <h2>{uiT("Mis espacios")}</h2>
                  </div>

                  <div className="modules-grid">
                    {modules.map(({
                      id, title, description, icon: Icon, color
                    }) => (
                      <motion.button
                        key={id}
                        whileTap={{ scale: 0.96 }}
                        className="module-card"
                        onClick={() => navigateTo(id)}
                        disabled={navigationLocked}
                      >
                        <div
                          className="module-icon"
                          style={{
                            color,
                            background: `color-mix(in srgb, ${color} 13%, transparent)`
                          }}
                        >
                          <Icon size={24} />
                        </div>

                        <strong>{title}</strong>
                        <span>{description}</span>
                        <ChevronRight
                          className="module-arrow"
                          size={17}
                        />
                      </motion.button>
                    ))}
                  </div>
                </section>

                <section className="section">
                  <div className="section-heading">
                    <h2>{uiT("Próximas actividades")}</h2>

                    <button
                      className="text-button"
                      onClick={() => setPage('calendar')}
                    >{uiT("Ver todo")}</button>
                  </div>

                  {upcomingEvents.length > 0 ? (
                    <div className="activities-list">
                      {upcomingEvents.slice(0, 5).map(event => (
                        <ActivityCard
                          profile={profile}
                          key={event.id}
                          event={event}
                        />
                      ))}

                      <button
                        className="primary-button full-button"
                        onClick={openCreate}
                      >
                        <Plus size={18} />{uiT("Nueva actividad")}</button>
                    </div>
                  ) : (
                    <div className="empty-state">
                      <CalendarDays size={34} />
                      <h3>{uiT("Tu agenda está libre")}</h3>
                      <p>{uiT("Aquí aparecerán tus próximos compromisos.")}</p>

                      <button
                        className="primary-button"
                        onClick={openCreate}
                      >
                        <Plus size={18} />{uiT("Nueva actividad")}</button>
                    </div>
                  )}
                </section>
              </>
            ) : (
              <section className="page-section">

                <div className="page-title-row">
                  <button
                    className="icon-button"
                    aria-label={uiT("Volver")}
                    onClick={() => {
                      if (
                        page === 'university' &&
                        universityBackRef.current
                      ) {
                        universityBackRef.current();
                        return;
                      }

                      setPage(page === 'create' ? returnPage : 'home');
                    }}
                  >
                    <ArrowLeft size={21} />
                  </button>

                  <h1>
                    {page === 'dalia'
                      ? profile.specialPersonName
                      : titles[page]}
                  </h1>
                </div>

                {page === 'create' ? (
                  <EventForm
                    profile={profile}
                    key={editingEvent?.id || selectedDate || 'new'}
                    initialData={
                      editingEvent ||
                      (selectedDate ? { date: selectedDate } : {})
                    }
                    onConfirm={handleCreateEvent}
                    onCancel={() => {
                      setEditingEvent(null);
                      setSelectedDate(null);
                      setPage(returnPage);
                    }}
                  />
                ) : page === 'calendar' ? (
                  <>
                    <button
                      className="primary-button full-button"
                      onClick={openCreate}
                    >
                      <Plus size={19} />{uiT("Nueva actividad")}</button>

                    <AgendaCalendar
                      searchTarget={searchTarget}
                      onSearchHandled={() => setSearchTarget(null)}
                      profile={profile}
                      events={sortedEvents}
                      onComplete={handleCompleteEvent}
                      onDelete={handleDeleteEvent}
                      onBulkDelete={handleBulkDeleteEvents}
                      bulkDeleting={bulkDeleting}
                      onReopen={handleReopenEvent}
                      onEdit={openEdit}
                      onCreate={openCreate}
                      agendaTarget={agendaTarget}
                      onAgendaTargetHandled={() => setAgendaTarget(null)}
                      agendaView={agendaView}
                      onAgendaViewChange={setAgendaView}
                    />
                  </>
                ) : page === 'dailySummary' ? (
                  <DailySummary
                    profile={profile}
                    onOpenActivities={handleOpenStatisticsActivities}
                    onOpenStudies={() => navigateTo('university')}
                  />
                ) : page === 'statistics' ? (
                  <Statistics
                    profile={profile}
                    onOpenActivities={handleOpenStatisticsActivities}
                  />
                ) : page === 'notifications' ? (
                  <NotificationCenter
                    key={notificationAccountId || 'local'}
                    accountId={notificationAccountId}
                    onSelect={openNotificationTarget}
                  />
                ) : page === 'search' ? (
                  <GlobalSearch
                    profile={profile}
                    query={searchQuery}
                    setQuery={setSearchQuery}
                    category={searchCategory}
                    setCategory={setSearchCategory}
                    onSelect={item => {
                      setSearchTarget(item);
                      navigateTo(item.page);
                    }}
                  />
                ) : page === 'dalia' ? (
                  <SpecialPerson
                    profile={profile}
                    searchTarget={searchTarget}
                    onSearchHandled={() => setSearchTarget(null)}
                  />
                ) : page === 'notes' ? (
                  <Notes
                    searchTarget={searchTarget}
                    onSearchHandled={() => setSearchTarget(null)}
                  />
                ) : page === 'university' ? (
                  <University
                    searchTarget={searchTarget}
                    onSearchHandled={() => setSearchTarget(null)}
                    backRef={universityBackRef}
                    onBack={() => navigateTo('home')}
                    onNavigationLock={setNavigationLocked}
                  />
                ) : page === 'settings' ? (
                  <ProfileSettings
                    onNavigationLock={setNavigationLocked}
                    profile={profile}
                    theme={theme}
                    onToggleTheme={toggleTheme}
                    onSave={handleProfileSave}
                    searchTarget={searchTarget}
                    onSearchHandled={() => setSearchTarget(null)}
                  />
                ) : page === 'voice' ? (
                  <JKAssistant onNavigate={handleJKNavigate} onSaveProfile={handleProfileSave} onNavigationLock={setNavigationLocked} widgetVoiceRequest={widgetVoiceRequest} onWidgetVoiceConsumed={setWidgetVoiceRequest} />
                ) : (
                  <div className="empty-state">
                    {page === 'voice'
                      ? <Mic size={40} />
                      : <Sparkles size={34} />}

                    <h3>{uiT("Módulo en preparación")}</h3>
                    <p>{uiT("Próximamente integraremos sus funcionalidades.")}</p>
                  </div>
                )}
              </section>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
      </TTAppScroll>

      <AnimatePresence>
        {bulkDeleteEvents.length > 0 && (
          <BulkDeleteConfirmation
            events={bulkDeleteEvents}
            onConfirm={confirmBulkDeleteEvents}
            onCancel={() => {
              if (!bulkDeleting) {
                setBulkDeleteEvents([]);
              }
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {eventToDelete && (
          <DeleteConfirmation
            event={eventToDelete}
            onConfirm={confirmDeleteEvent}
            onCancel={() => setEventToDelete(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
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

      <AnimatePresence>
        {showAnniversary && (
          <AnniversaryCelebration
            profile={profile}
            onClose={closeAnniversary}
          />
        )}
      </AnimatePresence>

      <nav
        className="bottom-nav"
        aria-label={uiT("Navegación principal")}
      >
        {navigation.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => navigateTo(id)}
            disabled={navigationLocked}
            className={`nav-item ${page === id ? 'active' : ''
              } ${id === 'voice' ? 'voice-nav' : ''}`}
            aria-current={page === id ? 'page' : undefined}
          >
            <div className="nav-icon">
              <Icon size={23} />
            </div>
            <span>{label}</span>
          </button>
        ))}
      </nav>

    </div>
  );
}

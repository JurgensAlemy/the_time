import { uiT, uiLocale } from "../services/i18n";
import { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'motion/react';
import SharedNotificationVisual from './SharedNotificationVisual';

import {
    Bell,
    BellOff,
    CalendarClock,
    CalendarDays,
    StickyNote,
    GraduationCap,
    Heart,
    Mail,
    CheckCheck,
    Trash2,
    ChevronRight,
    Clock,
    AlertCircle,
    Camera,
    Gift,
    CalendarHeart,
    Sunrise,
    ShieldCheck
} from 'lucide-react';

import {
    getNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    deleteNotification,
    clearNotificationHistory
} from '../services/notificationCenterService';

import { testNotification } from '../services/notificationService';
import { Capacitor } from '@capacitor/core';

import '../styles/notification-center.css';

const filters = [
    { id: 'all', label: uiT('Recibidas') },
    { id: 'unread', label: uiT('Sin leer') },
    { id: 'scheduled', label: uiT('Próximas') },
    { id: 'shared', label: uiT('Compartidas') },
    { id: 'history', label: uiT('Historial') }
];

const types = {
    backupReminder: {
        label: uiT('Copias de seguridad'),
        icon: ShieldCheck,
        color: '#34d399'
    },
    dailySummary: {
        label: uiT('Resumen diario'),
        icon: Sunrise,
        color: '#fbbf24'
    },
    event: {
        label: uiT('Agenda'),
        icon: CalendarDays,
        color: 'var(--accent)'
    },
    note: {
        label: uiT('Notas'),
        icon: StickyNote,
        color: '#fbbf24'
    },
    schedule: {
        label: uiT('Mis estudios'),
        icon: GraduationCap,
        color: '#60a5fa'
    },
    specialDate: {
        label: uiT('Fecha especial'),
        icon: Heart,
        color: 'var(--special-accent, #f472b6)'
    },
    anniversary: {
        label: uiT('Aniversario'),
        icon: Heart,
        color: 'var(--special-accent, #f472b6)'
    },
    letter: {
        label: uiT('Carta'),
        icon: Mail,
        color: 'var(--special-accent, #f472b6)'
    },
    sharedMoment: {
        label: uiT('Recuerdo compartido'),
        icon: Camera,
        color: '#f472b6'
    },

    sharedWish: {
        label: uiT('Deseo compartido'),
        icon: Gift,
        color: '#a78bfa'
    },

    sharedSpecialDate: {
        label: uiT('Fecha compartida'),
        icon: CalendarHeart,
        color: '#fbbf24'
    },

    sharedLetter: {
        label: uiT('Carta compartida'),
        icon: Mail,
        color: '#fb7185'
    },
    system: {
        label: 'The Time',
        icon: Bell,
        color: 'var(--accent)'
    }
};

const statuses = {
    scheduled: 'Programada',
    delivered: 'Recibida',
    unconfirmed: 'Entrega no confirmada',
    cancelled: 'Cancelada',
    error: 'Error'
};

function formatDate(value) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '';

    return date.toLocaleString(uiLocale(), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

export default function NotificationCenter({
    onSelect,
    accountId = null
}) {
    const [filter, setFilter] = useState('all');

    const [visibleLimit, setVisibleLimit] = useState(10);

    useEffect(() => {
        setVisibleLimit(10);
    }, [filter]);

    const [message, setMessage] = useState('');
    const [confirmClear, setConfirmClear] = useState(false);
    const [testing, setTesting] = useState(false);

    useEffect(() => {
        if (!message) return;

        const timer = setTimeout(() => {
            setMessage('');
        }, 3500);

        return () => clearTimeout(timer);
    }, [message]);

    async function handleTestNotification() {
        if (!Capacitor.isNativePlatform()) {
            setMessage(uiT('Disponible en la aplicación de Android.'));
            return;
        }

        setTesting(true);

        try {
            await testNotification();
            setMessage(uiT('Recibirás una notificación en 10 segundos.'));
        } catch (error) {
            setMessage(error.message || uiT('No se pudo enviar la prueba.'));
        } finally {
            setTesting(false);
        }
    }

    async function handleDeleteNotification(id) {
        try {
            const deleted = await deleteNotification(id, accountId);

            if (deleted) {
                setMessage(uiT('Notificación eliminada correctamente.'));
            }
        } catch (error) {
            setMessage(uiT('No se pudo eliminar la notificación.'));
        }
    }

    async function handleClearHistory() {
        try {
            await clearNotificationHistory(accountId);
            setConfirmClear(false);
            setMessage(uiT('Historial eliminado correctamente.'));
        } catch (error) {
            setMessage(uiT('No se pudo limpiar el historial.'));
        }
    }

    const notifications = useLiveQuery(
        () => getNotifications(accountId),
        [accountId],
        []
    ) || [];

    const unreadCount = notifications.filter(
        item => item.status === 'delivered' && !item.read
    ).length;

    const scheduledCount = notifications.filter(
        item => item.status === 'scheduled'
    ).length;

    const visibleNotifications = notifications
        .filter(item => {
            switch (filter) {
                case 'unread':
                    return item.status === 'delivered' &&
                        !item.read;

                case 'scheduled':
                    return item.status === 'scheduled';

                case 'history':
                    return item.status !== 'scheduled';

                case 'shared':
                    return item.shared === true;

                default:
                    return item.status === 'delivered';
            }
        })
        .sort((a, b) => {
            const aScheduled = a.status === 'scheduled';
            const bScheduled = b.status === 'scheduled';

            if (aScheduled && bScheduled) {
                return a.scheduledAt.localeCompare(b.scheduledAt);
            }

            if (aScheduled !== bScheduled) {
                return aScheduled ? 1 : -1;
            }

            return b.scheduledAt.localeCompare(a.scheduledAt);
        });

    async function handleRead(item) {
        if (item.status === 'delivered' && !item.read) {
            await markNotificationAsRead(item.id, accountId);
        }

        await onSelect?.(item);
    }

    return (
        <div className="nc-page">

            <section className="nc-hero">
                <div className="nc-hero-icon">
                    <Bell size={28} />
                </div>

                <span className="nc-eyebrow">{uiT("TU CENTRO DE AVISOS")}</span>

                <h2>{uiT("Siempre al tanto.")}</h2>

                <p>{uiT("Tus recordatorios y momentos importantes, en un solo lugar.")}</p>
            </section>

            <div className="nc-stats">
                <button
                    className="nc-stat"
                    onClick={() => setFilter('unread')}
                >
                    <Bell size={22} />
                    <strong>{unreadCount}</strong>
                    <span>{uiT("Sin leer")}</span>
                </button>

                <button
                    className="nc-stat nc-stat-upcoming"
                    onClick={() => setFilter('scheduled')}
                >
                    <CalendarClock size={22} />
                    <strong>{scheduledCount}</strong>
                    <span>{uiT("Programadas")}</span>
                </button>
            </div>

            <div className="nc-filters">
                {filters.map(item => (
                    <button
                        key={item.id}
                        className={
                            filter === item.id
                                ? 'nc-filter active'
                                : 'nc-filter'
                        }
                        onClick={() => setFilter(item.id)}
                    >
                        {item.label}
                    </button>
                ))}
            </div>

            <div className="nc-list-header">
                <h3>
                    {filters.find(
                        item => item.id === filter
                    )?.label}
                </h3>

                {unreadCount > 0 && (
                    <button
                        className="nc-read-all"
                        onClick={() => {
                            markAllNotificationsAsRead(accountId)
                                .catch(() =>
                                    setMessage(
                                        uiT('No se pudieron marcar todos los avisos.')
                                    )
                                );
                        }}
                    >
                        <CheckCheck size={17} />{uiT("Leer todas")}</button>
                )}
            </div>

            {visibleNotifications.length === 0 ? (
                <div className="nc-empty">
                    <div className="nc-empty-icon">
                        <BellOff size={32} />
                    </div>

                    <h3>{uiT("No hay notificaciones")}</h3>

                    <p>{uiT("Los avisos aparecerán aquí cuando tengas recordatorios disponibles.")}</p>
                </div>
            ) : (
                <div className="nc-list">
                    {visibleNotifications.slice(0, visibleLimit).map(item => {
                        const type =
                            types[item.type] || types.system;

                        const Icon = type.icon;

                        const unread =
                            item.status === 'delivered' &&
                            !item.read;

                        return (
                            <motion.article
                                layout
                                initial={{
                                    opacity: 0,
                                    y: 8
                                }}
                                animate={{
                                    opacity: 1,
                                    y: 0
                                }}
                                key={item.id}
                                className={
                                    `nc-item ${unread
                                        ? 'unread'
                                        : ''}`
                                }
                            >
                                <button
                                    className="nc-item-main"
                                    onClick={() =>
                                        handleRead(item)
                                    }
                                >
                                    <SharedNotificationVisual
                                        item={item}
                                        icon={Icon}
                                        color={type.color}
                                    />

                                    <div className="nc-item-content">
                                        <span className="nc-item-type">
                                            {type.label}
                                        </span>

                                        <h4>{item.title}</h4>

                                        <p>{item.body}</p>

                                        <div className="nc-item-meta">
                                            <Clock size={13} />

                                            {formatDate(
                                                item.scheduledAt
                                            )}
                                        </div>

                                        <span
                                            className={
                                                `nc-status ${item.status} ${item.status === 'delivered' && item.read
                                                    ? 'is-read'
                                                    : ''
                                                }`
                                            }
                                        >
                                            {item.status === 'delivered'
                                                ? item.read
                                                    ? uiT('Leída')
                                                    : uiT('Sin leer')
                                                : statuses[item.status]}
                                        </span>
                                    </div>

                                    {unread && (
                                        <span className="nc-dot" />
                                    )}

                                    <ChevronRight size={17} />
                                </button>

                                {item.status !== 'scheduled' && (
                                    <button
                                        className="nc-delete"
                                        aria-label={uiT("Eliminar del historial")}
                                        onClick={() =>
                                            handleDeleteNotification(item.id)
                                        }
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                )}
                            </motion.article>
                        );
                    })}
                </div>
            )}

            {visibleNotifications.length > visibleLimit && (
                <button
                    className="nc-load-more"
                    onClick={() => setVisibleLimit(current => current + 10)}
                >{uiT("Ver más notificaciones")}<span>
                        {visibleLimit}{uiT(" de ")}{visibleNotifications.length}
                    </span>
                </button>
            )}

            <section className="nc-tools">
                <h3>{uiT("Herramientas de notificaciones")}</h3>

                <button
                    className="nc-tool-button"
                    onClick={handleTestNotification}
                    disabled={testing}
                >
                    <Bell size={19} />
                    {testing ? uiT('Programando...') : uiT('Probar notificación')}
                </button>

                <button
                    className="nc-tool-button nc-tool-danger"
                    onClick={() => setConfirmClear(true)}
                >
                    <Trash2 size={19} />{uiT("Limpiar historial")}</button>

                {confirmClear && (
                    <div className="nc-confirm">
                        <h4>{uiT("¿Limpiar el historial?")}</h4>

                        <p>{uiT("Se eliminarán los avisos del historial. Tus recordatorios programados se conservarán.")}</p>

                        <div className="nc-confirm-actions">
                            <button
                                onClick={() => setConfirmClear(false)}
                            >{uiT("Cancelar")}</button>

                            <button
                                className="nc-confirm-delete"
                                onClick={handleClearHistory}
                            >{uiT("Eliminar")}</button>
                        </div>
                    </div>
                )}

                {message && (
                    <p className="nc-tool-message" role="status">
                        {message}
                    </p>
                )}
            </section>

            <div className="nc-info">
                <AlertCircle size={16} />

                <p>{uiT("Tus recordatorios se almacenan localmente. Algunas entregas pueden no ser confirmadas por Android.")}</p>
            </div>

        </div>
    );
}
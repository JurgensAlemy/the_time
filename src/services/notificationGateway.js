import { getNotificationBranding } from './androidBrandService';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { getNotificationChannel } from './notificationChannelService';

import {
    registerScheduledNotifications,
    registerCancelledNotifications
} from './notificationRegistryService';

export async function scheduleTrackedNotifications(
    notifications
) {
    if (!Capacitor.isNativePlatform()) return;

    if (!notifications?.length) return;

    console.log('Notificaciones por programar:', notifications);

    const channelId = await getNotificationChannel();

    const branding = await getNotificationBranding();
    const configuredNotifications = notifications.map(item => ({
        ...item,
        ...branding,
        ...(channelId ? { channelId } : {})
    }));

    const result = await LocalNotifications.schedule({
        notifications: configuredNotifications
    });

    console.log('Resultado de Android:', result);

    try {
        await registerScheduledNotifications(notifications);
        console.log('Notificaciones registradas correctamente.');
    } catch (error) {
        console.error(
            'Error al registrar las notificaciones:',
            error
        );
    }

    return result;
}

export async function cancelTrackedNotifications(
    notifications
) {
    if (!Capacitor.isNativePlatform()) return;

    if (!notifications?.length) return;

    await LocalNotifications.cancel({
        notifications
    });

    try {
        await registerCancelledNotifications(notifications);
    } catch (error) {
        console.error(
            'Error al registrar la cancelación:',
            error
        );
    }
}

export async function refreshPendingNotificationChannels() {
    if (Capacitor.getPlatform() !== 'android') return;

    const channelId = await getNotificationChannel();
    const pending = await LocalNotifications.getPending();

    const branding = await getNotificationBranding();
    for (const item of pending.notifications) {
        if (!item.schedule?.at) continue;

        const date = new Date(item.schedule.at);

        if (
            Number.isNaN(date.getTime()) ||
            date.getTime() <= Date.now()
        ) {
            continue;
        }

        await LocalNotifications.schedule({
            notifications: [{
                ...item,
                ...branding,
                channelId,
                schedule: {
                    ...item.schedule,
                    at: date
                }
            }]
        });
    }
}
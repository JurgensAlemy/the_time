import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

import {
    requestNotificationPermissions
} from './notificationService';

import {
    scheduleTrackedNotifications,
    cancelTrackedNotifications
} from './notificationGateway';

export async function cancelLetterNotifications(letterId) {
    if (!Capacitor.isNativePlatform()) return;

    const pending = await LocalNotifications.getPending();

    const notifications = pending.notifications
        .filter(notification =>
            notification.extra?.type === 'letter' &&
            String(notification.extra?.letterId) ===
            String(letterId)
        )
        .map(notification => ({
            id: notification.id
        }));

    if (notifications.length > 0) {
        await cancelTrackedNotifications(notifications);
    }
}

export async function scheduleLetterNotification(letter) {
    if (!Capacitor.isNativePlatform()) return;

    await cancelLetterNotifications(letter.id);

    if (
        !letter.reminderEnabled ||
        !letter.openDate ||
        letter.status === 'opened'
    ) {
        return;
    }

    const reminderDate = new Date(
        `${letter.openDate}T${letter.reminderTime || '09:00'}:00`
    );

    if (Number.isNaN(reminderDate.getTime())) {
        throw new Error('Fecha de apertura inválida.');
    }

    if (reminderDate.getTime() <= Date.now()) {
        return;
    }

    const granted = await requestNotificationPermissions();

    if (!granted) {
        throw new Error(
            'Permiso de notificaciones no concedido.'
        );
    }

    const pending = await LocalNotifications.getPending();

    const usedIds = new Set(
        pending.notifications.map(item => item.id)
    );

    usedIds.add(999999);

    let notificationId;

    do {
        notificationId =
            Math.floor(Math.random() * 2147483646) + 1;
    } while (usedIds.has(notificationId));

    await scheduleTrackedNotifications([
        {
            id: notificationId,
            title: '¡Tienes una carta especial! 💌',
            body: `Ha llegado el día de abrir "${letter.title}".`,
            schedule: {
                at: reminderDate,
                allowWhileIdle: true
            },
            extra: {
                type: 'letter',
                letterId: String(letter.id)
            }
        }
    ]);
}
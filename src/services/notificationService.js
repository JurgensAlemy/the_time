
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { getProfile } from './profileService';

import {
    scheduleTrackedNotifications,
    cancelTrackedNotifications
} from './notificationGateway';

import { db } from './database';

export async function requestNotificationPermissions() {
    if (!Capacitor.isNativePlatform()) {
        return false;
    }

    let permissions = await LocalNotifications.checkPermissions();

    if (permissions.display !== 'granted') {
        permissions = await LocalNotifications.requestPermissions();
    }

    return permissions.display === 'granted';
}

export async function testNotification() {
    const granted = await requestNotificationPermissions();

    if (!granted) {
        throw new Error('Permiso de notificaciones no concedido.');
    }

    await scheduleTrackedNotifications([
        {
            id: 999999,
            title: 'The Time',
            body: '¡Tus recordatorios funcionan correctamente!',
            schedule: {
                at: new Date(Date.now() + 10000),
                allowWhileIdle: true
            }
        }
    ]);
}

export async function cancelEventNotifications(eventId) {
    if (!Capacitor.isNativePlatform()) return;

    const pending = await LocalNotifications.getPending();

    const notifications = pending.notifications
        .filter(notification =>
            notification.extra?.type !== 'specialDate' &&
            Number(notification.extra?.eventId) === Number(eventId)
        )
        .map(notification => ({
            id: notification.id
        }));

    if (notifications.length > 0) {
        await cancelTrackedNotifications(notifications);
    }
}

async function canScheduleEvent(eventId) {
    const event = await db.events.get(
        Number(eventId)
    );

    if (
        !event ||
        event.archivedAt ||
        event.status === 'completed' ||
        !event.reminders?.length
    ) {
        return false;
    }

    if (event.source === 'academicTask') {
        const profile = await getProfile();

        if (!profile.studiesEnabled) {
            return false;
        }

        const task = await db.academicTasks.get(
            Number(event.academicTaskId)
        );

        if (!task) return false;

        const cycle = await db.cycles.get(
            Number(task.cycleId)
        );

        if (!cycle || cycle.archivedAt) {
            return false;
        }
    }

    return true;
}

export async function scheduleEventNotifications(event) {
    if (!Capacitor.isNativePlatform()) return;

    await cancelEventNotifications(event.id);

    const current = await db.events.get(
        Number(event.id)
    );

    if (!current || current.archivedAt) {
        return;
    }

    event = current;

    if (event.source === 'academicTask') {
        const profile = await getProfile();

        if (!profile.studiesEnabled) {
            return;
        }

        const task = await db.academicTasks.get(
            Number(event.academicTaskId)
        );

        if (!task) return;

        const cycle = await db.cycles.get(
            Number(task.cycleId)
        );

        if (!cycle || cycle.archivedAt) {
            return;
        }
    }

    if (
        event.status === 'completed' ||
        !event.reminders?.length
    ) {
        return;
    }

    const granted = await requestNotificationPermissions();

    if (!granted) {
        throw new Error('Permiso de notificaciones no concedido.');
    }

    const eventDate = new Date(
        `${event.date}T${event.time || '09:00'}:00`
    );

    if (Number.isNaN(eventDate.getTime())) {
        throw new Error('Fecha de actividad inválida.');
    }

    const notifications = [];

    const pending = await LocalNotifications.getPending();
    const usedIds = new Set(
        pending.notifications.map(item => item.id)
    );

    usedIds.add(999999);

    for (const minutes of new Set(event.reminders)) {
        const reminderDate = new Date(
            eventDate.getTime() - Number(minutes) * 60000
        );

        if (reminderDate.getTime() <= Date.now()) {
            continue;
        }

        let notificationId;

        do {
            notificationId = Math.floor(
                Math.random() * 2147483646
            ) + 1;
        } while (usedIds.has(notificationId));

        usedIds.add(notificationId);

        notifications.push({
            id: notificationId,
            title: event.title,
            body: Number(minutes) === 0
                ? 'Es hora de tu actividad.'
                : `Tu actividad comienza en ${minutes} minutos.`,
            schedule: {
                at: reminderDate,
                allowWhileIdle: true
            },
            extra: {
                eventId: Number(event.id)
            }
        });
    }

    if (notifications.length > 0) {
        if (!(await canScheduleEvent(event.id))) {
            return;
        }

        await scheduleTrackedNotifications(notifications);

        if (!(await canScheduleEvent(event.id))) {
            await cancelTrackedNotifications(
                notifications.map(item => ({
                    id: item.id
                }))
            );
        }
    }
}

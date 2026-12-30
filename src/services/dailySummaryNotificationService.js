import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { db } from './database';

import {
    scheduleTrackedNotifications,
    cancelTrackedNotifications
} from './notificationGateway';

let syncQueue = Promise.resolve();

export async function cancelDailySummaryNotifications() {
    if (!Capacitor.isNativePlatform()) return;

    const pending = await LocalNotifications.getPending();

    const notifications = pending.notifications
        .filter(item => item.extra?.type === 'dailySummary')
        .map(item => ({ id: item.id }));

    await cancelTrackedNotifications(notifications);
}

async function synchronize(profile) {
    if (!Capacitor.isNativePlatform()) return;

    if (!profile.dailySummaryNotificationEnabled) {
        await cancelDailySummaryNotifications();
        return;
    }

    const time = profile.dailySummaryTime || '08:00';

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
        throw new Error('La hora del resumen no es válida.');
    }

    let permission = await LocalNotifications.checkPermissions();

    if (permission.display !== 'granted') {
        permission = await LocalNotifications.requestPermissions();
    }

    if (permission.display !== 'granted') {
        throw new Error(
            'No tienes permisos para recibir notificaciones.'
        );
    }

    const [hours, minutes] = time.split(':').map(Number);

    const now = new Date();

    const pending = await LocalNotifications.getPending();

    const expectedDates = [];

    for (let day = 0; day <= 30; day++) {
        const date = new Date(now);

        date.setDate(date.getDate() + day);
        date.setHours(hours, minutes, 0, 0);

        if (date > now) {
            expectedDates.push(date);
        }

        if (expectedDates.length === 30) break;
    }

    const expectedTimes = new Set(
        expectedDates.map(date => date.getTime())
    );

    const existingTimes = new Set();
    const toCancel = [];

    const title = 'Tu resumen diario ☀️';

    const body = profile.name
        ? `Hola, ${profile.name}. Revisa tus actividades y organiza tu día.`
        : 'Revisa tus actividades y organiza tu día.';

    for (const item of pending.notifications) {
        if (item.extra?.type !== 'dailySummary') continue;

        const timestamp = new Date(
            item.schedule?.at
        ).getTime();

        if (
            !expectedTimes.has(timestamp) ||
            existingTimes.has(timestamp) ||
            item.title !== title ||
            item.body !== body
        ) {
            toCancel.push({ id: item.id });
        } else {
            existingTimes.add(timestamp);
        }
    }

    await cancelTrackedNotifications(toCancel);

    const usedIds = new Set(
        pending.notifications.map(item => item.id)
    );

    const history = await db.notifications.toArray();

    history.forEach(item => usedIds.add(item.nativeId));

    usedIds.add(999999);

    const notifications = [];

    for (const date of expectedDates) {
        if (existingTimes.has(date.getTime())) continue;

        let id;

        do {
            id = Math.floor(Math.random() * 2000000000) + 1;
        } while (usedIds.has(id));

        usedIds.add(id);

        notifications.push({
            id,
            title,
            body,
            schedule: {
                at: date,
                allowWhileIdle: true
            },
            extra: {
                type: 'dailySummary'
            }
        });
    }

    await scheduleTrackedNotifications(notifications);
}

export function syncDailySummaryNotifications(profile) {
    const task = syncQueue.then(() => synchronize(profile));

    syncQueue = task.catch(() => { });

    return task;
}
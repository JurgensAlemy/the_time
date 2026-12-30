import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { db } from './database';

import {
    scheduleTrackedNotifications,
    cancelTrackedNotifications
} from './notificationGateway';

let syncQueue = Promise.resolve();

export async function cancelBackupReminders() {
    if (!Capacitor.isNativePlatform()) return;

    const pending = await LocalNotifications.getPending();

    const notifications = pending.notifications
        .filter(item => item.extra?.type === 'backupReminder')
        .map(item => ({ id: item.id }));

    await cancelTrackedNotifications(notifications);
}

async function synchronize(profile) {
    if (!Capacitor.isNativePlatform()) return;

    if (!profile.backupReminderEnabled) {
        await cancelBackupReminders();
        return;
    }

    const day = Number(profile.backupReminderDay ?? 0);
    const time = profile.backupReminderTime || '18:00';

    if (
        !Number.isInteger(day) ||
        day < 0 ||
        day > 6 ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    ) {
        throw new Error('Horario de respaldo no válido.');
    }

    const permission = await LocalNotifications.checkPermissions();

    if (permission.display !== 'granted') return;

    const [hours, minutes] = time.split(':').map(Number);

    const now = new Date();
    const firstDate = new Date(now);

    firstDate.setDate(
        firstDate.getDate() +
        ((day - firstDate.getDay() + 7) % 7)
    );

    firstDate.setHours(hours, minutes, 0, 0);

    if (firstDate <= now) {
        firstDate.setDate(firstDate.getDate() + 7);
    }

    const externalDate = Date.parse(
        localStorage.getItem('thetime-external-declared') || ''
    );

    const expectedDates = [];

    for (let week = 0; week < 12; week++) {
        const date = new Date(firstDate);

        date.setDate(date.getDate() + week * 7);

        if (
            Number.isFinite(externalDate) &&
            date.getTime() - externalDate < 604800000
        ) {
            continue;
        }

        expectedDates.push(date);
    }

    const title = 'Protege tus recuerdos 💜';

    const body = profile.name
        ? `${profile.name}, ¿hacemos una copia de seguridad? Guarda tus recuerdos en un lugar seguro fuera del celular.`
        : 'Es momento de proteger tus recuerdos. Crea una copia de seguridad y guárdala fuera del celular.';

    const pending = await LocalNotifications.getPending();

    const expectedTimes = new Set(
        expectedDates.map(date => date.getTime())
    );

    const existingTimes = new Set();
    const toCancel = [];

    for (const item of pending.notifications) {
        if (item.extra?.type !== 'backupReminder') continue;

        const timestamp = new Date(item.schedule?.at).getTime();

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
                type: 'backupReminder'
            }
        });
    }

    await scheduleTrackedNotifications(notifications);
}

export function syncBackupReminders(profile) {
    const task = syncQueue.then(() => synchronize(profile));

    syncQueue = task.catch(() => { });

    return task;
}
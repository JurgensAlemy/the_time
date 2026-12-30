
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

import { db } from './database';

import {
    requestNotificationPermissions
} from './notificationService';

import {
    calculateNextDate
} from './specialDateUtils';

import {
    scheduleTrackedNotifications,
    cancelTrackedNotifications
} from './notificationGateway';

let syncQueue = Promise.resolve();

function enqueue(task) {
    const execution = syncQueue.then(task);
    syncQueue = execution.catch(() => { });
    return execution;
}

async function cancelNotifications(id) {
    if (!Capacitor.isNativePlatform()) return;

    const pending = await LocalNotifications.getPending();

    const notifications = pending.notifications
        .filter(notification =>
            notification.extra?.type === 'specialDate' &&
            String(notification.extra?.specialDateId) === String(id)
        )
        .map(notification => ({
            id: notification.id
        }));

    if (notifications.length > 0) {
        await cancelTrackedNotifications(notifications);
    }
}

export function cancelSpecialDateNotifications(id) {
    return enqueue(() => cancelNotifications(id));
}

async function synchronizeSpecialDate(item) {
    if (!Capacitor.isNativePlatform()) return;

    if (
        !item.reminderEnabled ||
        !item.reminderDays?.length
    ) {
        await cancelNotifications(item.id);
        return;
    }

    const granted = await requestNotificationPermissions();

    if (!granted) {
        throw new Error(
            'Permiso de notificaciones no concedido.'
        );
    }

    const result = calculateNextDate(
        item.date,
        item.annual
    );

    if (result.isPast) {
        await cancelNotifications(item.id);
        return;
    }

    const [hours, minutes] = (
        item.reminderTime || '09:00'
    ).split(':').map(Number);

    const pending = await LocalNotifications.getPending();

    const usedIds = new Set(
        pending.notifications.map(item => Number(item.id))
    );

    const history = await db.notifications.toArray();

    for (const record of history) {
        usedIds.add(Number(record.nativeId));
    }

    usedIds.add(999999);

    const expectedNotifications = new Map();

    const [, originalMonth, originalDay] =
        item.date.split('-').map(Number);

    const yearsToSchedule = item.annual ? 5 : 1;
    const now = Date.now();

    for (let yearOffset = 0;
        yearOffset < yearsToSchedule;
        yearOffset++
    ) {
        const year =
            result.nextDate.getFullYear() + yearOffset;

        const lastDay = new Date(
            year,
            originalMonth,
            0
        ).getDate();

        const occurrence = new Date(
            year,
            originalMonth - 1,
            Math.min(originalDay, lastDay),
            hours,
            minutes,
            0
        );

        for (const days of new Set(
            item.reminderDays.map(Number)
        )) {
            const reminderDate = new Date(occurrence);

            reminderDate.setDate(
                reminderDate.getDate() - days
            );

            if (reminderDate.getTime() <= now) {
                continue;
            }

            const body = days === 0
                ? item.description ||
                '¡Hoy es un día muy especial! ❤️'
                : days === 1
                    ? 'Mañana es un día especial. ❤️'
                    : `Faltan ${days} días para esta fecha especial. ❤️`;

            expectedNotifications.set(
                reminderDate.getTime(),
                {
                    title: item.title,
                    body,
                    schedule: {
                        at: reminderDate,
                        allowWhileIdle: true
                    },
                    extra: {
                        type: 'specialDate',
                        specialDateId: String(item.id)
                    }
                }
            );
        }
    }

    const existingNotifications = pending.notifications
        .filter(notification =>
            notification.extra?.type === 'specialDate' &&
            String(notification.extra?.specialDateId) === String(item.id)
        );

    const preservedTimes = new Set();
    const toCancel = [];

    for (const notification of existingNotifications) {
        const timestamp = new Date(
            notification.schedule?.at
        ).getTime();

        const expected = expectedNotifications.get(timestamp);

        const isValid =
            expected &&
            notification.title === expected.title &&
            notification.body === expected.body &&
            !preservedTimes.has(timestamp);

        if (isValid) {
            preservedTimes.add(timestamp);
        } else {
            toCancel.push({
                id: notification.id
            });
        }
    }

    if (toCancel.length > 0) {
        await cancelTrackedNotifications(toCancel);
    }

    const toSchedule = [];

    for (const [timestamp, notification]
        of expectedNotifications
    ) {
        if (preservedTimes.has(timestamp)) {
            continue;
        }

        let notificationId;

        do {
            notificationId = Math.floor(
                Math.random() * 2147483646
            ) + 1;
        } while (usedIds.has(notificationId));

        usedIds.add(notificationId);

        toSchedule.push({
            id: notificationId,
            ...notification
        });
    }

    if (toSchedule.length > 0) {
        await scheduleTrackedNotifications(toSchedule);
    }
}

export function scheduleSpecialDateNotifications(item) {
    return enqueue(() => synchronizeSpecialDate(item));
}

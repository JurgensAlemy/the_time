import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

import { db } from './database';

import {
    getLastKnownAccountId
} from './authService';

import {
    isNetworkConnected
} from './networkService';

import {
    getSharedReminderPlan
} from './sharedReminderService';

import {
    isNativeSharedReminder
} from './sharedReminderRegistryService';

import {
    scheduleTrackedNotifications,
    cancelTrackedNotifications
} from './notificationGateway';

let syncQueue = Promise.resolve();

export function buildSharedNativeReminderChanges(
    plan,
    pending,
    now = Date.now()
) {
    const expected = new Map(
        plan.reminders
            .filter(item =>
                item.accountId === plan.accountId &&
                item.coupleId === plan.coupleId &&
                Date.parse(item.scheduledAt) > now
            )
            .map(item => [item.key, item])
    );

    const preserved = new Set();

    const keep = [];
    const cancel = [];

    for (const notification of pending) {
        if (!isNativeSharedReminder(notification)) {
            continue;
        }

        const extra = notification.extra;

        const wanted = expected.get(
            extra.reminderKey
        );

        const timestamp = new Date(
            notification.schedule?.at ||
            extra.scheduledAt
        ).getTime();

        const valid =
            wanted &&
            !preserved.has(wanted.key) &&
            extra.accountId === wanted.accountId &&
            extra.coupleId === wanted.coupleId &&
            extra.kind === wanted.kind &&
            extra.sourceId === wanted.sourceId &&
            extra.displayTitle === wanted.title &&
            extra.displayBody === wanted.body &&
            timestamp === Date.parse(wanted.scheduledAt);

        if (valid) {
            preserved.add(wanted.key);
            keep.push(notification.id);
        } else {
            cancel.push({
                id: notification.id
            });
        }
    }

    const schedule = [...expected.values()]
        .filter(item => !preserved.has(item.key));

    return {
        keep,
        cancel,
        schedule
    };
}

async function cleanOtherScopes(
    accountId,
    coupleId = undefined
) {
    const pending =
        await LocalNotifications.getPending();

    const delivered =
        await LocalNotifications.getDeliveredNotifications();

    function shouldRemove(item) {
        if (!isNativeSharedReminder(item)) {
            return false;
        }

        return (
            !accountId ||
            item.extra.accountId !== accountId ||
            (
                coupleId !== undefined &&
                (
                    !coupleId ||
                    item.extra.coupleId !== coupleId
                )
            )
        );
    }

    const pendingToCancel =
        pending.notifications
            .filter(shouldRemove)
            .map(item => ({ id: item.id }));

    if (pendingToCancel.length) {
        await cancelTrackedNotifications(
            pendingToCancel
        );
    }

    const deliveredToRemove =
        delivered.notifications.filter(
            shouldRemove
        );

    if (deliveredToRemove.length) {
        await LocalNotifications.removeDeliveredNotifications({
            notifications: deliveredToRemove
        });
    }

    return {
        pending: pending.notifications.filter(
            item => !shouldRemove(item)
        ),

        delivered: delivered.notifications.filter(
            item => !shouldRemove(item)
        )
    };
}

async function performSync({
    accountId,
    enabled
}) {
    if (!Capacitor.isNativePlatform()) {
        return {
            native: false
        };
    }

    if (getLastKnownAccountId() !== accountId) {
        return;
    }

    // Cerrar sesión o desactivar el apartado especial.
    if (!accountId || !enabled) {
        await cleanOtherScopes(null, null);
        return;
    }

    // Eliminar alarmas de otras cuentas.
    await cleanOtherScopes(accountId);

    if (getLastKnownAccountId() !== accountId) {
        return;
    }

    // Conservar los recordatorios válidos
    // aunque el dispositivo esté sin conexión.
    if (!(await isNetworkConnected())) {
        const scope =
            await db.sharedNotificationScopes.get(accountId);

        if (scope) {
            const space = scope.coupleId
                ? await db.sharedCouples.get([
                    accountId,
                    scope.coupleId
                ])
                : null;

            await cleanOtherScopes(
                accountId,
                space?.status === 'ended'
                    ? null
                    : scope.coupleId
            );
        }

        return;
    }

    const plan = await getSharedReminderPlan();

    if (
        plan.accountId !== accountId ||
        getLastKnownAccountId() !== accountId
    ) {
        return;
    }

    const { pending, delivered } =
        await cleanOtherScopes(
            accountId,
            plan.coupleId
        );

    if (getLastKnownAccountId() !== accountId) {
        return;
    }

    const changes =
        buildSharedNativeReminderChanges(
            plan,
            pending
        );

    if (changes.cancel.length) {
        await cancelTrackedNotifications(
            changes.cancel
        );
    }

    if (!changes.schedule.length) {
        return {
            native: true,
            preserved: changes.keep.length,
            cancelled: changes.cancel.length,
            scheduled: 0
        };
    }

    const permissions =
        await LocalNotifications.checkPermissions();

    if (permissions.display !== 'granted') {
        return {
            native: true,
            permissionDenied: true
        };
    }

    const personalHistory =
        await db.notifications.toArray();

    const sharedHistory =
        await db.sharedNotificationInbox
            .filter(row => row.localReminder)
            .toArray();

    const usedIds = new Set([
        999999,

        ...pending.map(item => Number(item.id)),

        ...delivered.map(item => Number(item.id)),

        ...personalHistory.map(
            item => Number(item.nativeId)
        ),

        ...sharedHistory.map(
            item => Number(item.nativeId)
        )
    ]);

    const notifications = [];

    for (const item of changes.schedule) {
        const date = new Date(item.scheduledAt);

        if (date.getTime() <= Date.now()) {
            continue;
        }

        let nativeId;

        do {
            nativeId = Math.floor(
                Math.random() * 2147483646
            ) + 1;

        } while (usedIds.has(nativeId));

        usedIds.add(nativeId);

        notifications.push({
            id: nativeId,

            title: item.kind === 'letter'
                ? 'The Time · Carta especial'
                : 'The Time · Fecha especial',

            body: item.kind === 'letter'
                ? 'Tienes un recordatorio de carta.'
                : 'Tienes un recordatorio de Nuestro espacio.',

            schedule: {
                at: date,
                allowWhileIdle: true
            },

            extra: {
                type: 'sharedReminder',

                accountId: item.accountId,
                coupleId: item.coupleId,
                sourceId: item.sourceId,
                kind: item.kind,

                reminderKey: item.key,
                scheduledAt: item.scheduledAt,

                displayTitle: item.title,
                displayBody: item.body
            }
        });
    }

    if (getLastKnownAccountId() !== accountId) {
        return;
    }

    if (notifications.length) {
        await scheduleTrackedNotifications(
            notifications
        );

        // Si cambió la cuenta durante la programación,
        // cancelar las alarmas recién creadas.
        if (getLastKnownAccountId() !== accountId) {
            await cancelTrackedNotifications(
                notifications.map(item => ({
                    id: item.id
                }))
            );

            return;
        }
    }

    return {
        native: true,
        preserved: changes.keep.length,
        cancelled: changes.cancel.length,
        scheduled: notifications.length
    };
}

export function syncSharedNativeReminders({
    accountId = null,
    enabled = true
} = {}) {
    const execution = syncQueue.then(() =>
        performSync({
            accountId,
            enabled
        })
    );

    syncQueue = execution.catch(() => { });

    return execution;
}
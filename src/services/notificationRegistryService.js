import { db } from './database';

import {
    isNativeSharedReminder,
    registerSharedReminderRecord,
    cancelSharedReminderRecord
} from './sharedReminderRegistryService';

function getNotificationSource(notification) {
    const extra = notification.extra || {};

    switch (extra.type) {

        case 'backupReminder':
            return {
                type: 'backupReminder',
                sourceId: ''
            };

        case 'dailySummary':
            return {
                type: 'dailySummary',
                sourceId: ''
            };

        case 'note':
            return {
                type: 'note',
                sourceId: String(extra.noteId)
            };

        case 'universitySchedule':
            return {
                type: 'schedule',
                sourceId: String(extra.scheduleId)
            };

        case 'specialDate':
            return {
                type: extra.specialDateId === 'anniversary'
                    ? 'anniversary'
                    : 'specialDate',
                sourceId: String(extra.specialDateId)
            };

        case 'letter':
            return {
                type: 'letter',
                sourceId: String(extra.letterId)
            };

        default:
            if (extra.eventId != null) {
                return {
                    type: 'event',
                    sourceId: String(extra.eventId)
                };
            }

            return {
                type: 'system',
                sourceId: ''
            };
    }
}

export async function registerScheduledNotifications(
    notifications
) {

    const shared = notifications.filter(
        isNativeSharedReminder
    );

    for (const notification of shared) {
        await registerSharedReminderRecord(
            notification,
            'scheduled'
        );
    }

    notifications = notifications.filter(
        item => !isNativeSharedReminder(item)
    );

    if (!notifications.length) return;

    const now = new Date().toISOString();

    await db.transaction('rw', db.notifications, async () => {
        for (const notification of notifications) {
            const source = getNotificationSource(notification);

            const existing = await db.notifications
                .where('nativeId')
                .equals(notification.id)
                .first();

            const data = {
                nativeId: notification.id,
                type: source.type,
                sourceId: source.sourceId,
                title: notification.title || 'The Time',
                body: notification.body || '',
                extra: notification.extra || {},
                status: 'scheduled',
                read: 0,
                hidden: 0,
                scheduledAt: new Date(
                    notification.schedule.at
                ).toISOString(),
                createdAt: now,
                deliveredAt: null,
                readAt: null,
                cancelledAt: null,
                error: ''
            };

            if (existing) {
                await db.notifications.update(
                    existing.id,
                    data
                );
            } else {
                await db.notifications.add(data);
            }
        }
    });
}

export async function registerCancelledNotifications(
    notifications
) {
    const now = new Date().toISOString();

    for (const notification of notifications) {
        await cancelSharedReminderRecord(
            notification.id
        );
        await db.notifications
            .where('nativeId')
            .equals(notification.id)
            .filter(item => item.status === 'scheduled')
            .modify({
                status: 'cancelled',
                cancelledAt: now
            });
    }
}

export async function registerDeliveredNotification(
    notification
) {
    if (isNativeSharedReminder(notification)) {
        return registerSharedReminderRecord(
            notification,
            'delivered'
        );
    }
    const now = new Date().toISOString();
    const source = getNotificationSource(notification);

    await db.transaction('rw', db.notifications, async () => {
        const existing = await db.notifications
            .where('nativeId')
            .equals(notification.id)
            .first();

        if (existing) {
            await db.notifications.update(existing.id, {
                status: 'delivered',
                deliveredAt: existing.deliveredAt || now
            });

            return;
        }

        await db.notifications.add({
            nativeId: notification.id,
            type: source.type,
            sourceId: source.sourceId,
            title: notification.title || 'The Time',
            body: notification.body || '',
            extra: notification.extra || {},
            status: 'delivered',
            read: 0,
            scheduledAt: now,
            createdAt: now,
            deliveredAt: now,
            readAt: null,
            cancelledAt: null,
            error: ''
        });
    });
}
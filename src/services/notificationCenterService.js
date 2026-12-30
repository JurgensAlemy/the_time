import { db } from './database';

import {
    getCachedSharedNotifications,
    changeCachedSharedNotifications
} from './sharedNotificationCacheService';

function isSharedId(id) {
    return typeof id === 'string' &&
        id.startsWith('shared:');
}

export async function getNotifications(accountId = null) {
    const personal = await db.notifications
        .orderBy('scheduledAt')
        .reverse()
        .filter(item => !item.hidden)
        .toArray();

    const shared =
        await getCachedSharedNotifications(accountId);

    return [...personal, ...shared]
        .sort((a, b) =>
            String(b.scheduledAt)
                .localeCompare(String(a.scheduledAt))
        );
}

export async function getUnreadCount(accountId = null) {
    const notifications =
        await getNotifications(accountId);

    return notifications.filter(item =>
        item.status === 'delivered' &&
        !item.read &&
        !item.hidden
    ).length;
}

export async function markNotificationAsRead(
    id,
    accountId = null
) {
    if (isSharedId(id)) {
        return changeCachedSharedNotifications({
            accountId,
            notificationId: id
        });
    }

    return db.notifications.update(Number(id), {
        read: 1,
        readAt: new Date().toISOString()
    });
}

export async function markAllNotificationsAsRead(
    accountId = null
) {
    const now = new Date().toISOString();

    const personal = await db.notifications
        .filter(item =>
            item.status === 'delivered' &&
            !item.read
        )
        .modify({
            read: 1,
            readAt: now
        });

    const shared =
        await changeCachedSharedNotifications({
            accountId
        });

    return personal + shared;
}

export async function deleteNotification(
    id,
    accountId = null
) {
    if (isSharedId(id)) {
        const changed =
            await changeCachedSharedNotifications({
                accountId,
                notificationId: id,
                hide: true
            });

        return changed > 0;
    }

    const item = await db.notifications.get(
        Number(id)
    );

    if (!item || item.status === 'scheduled') {
        return false;
    }

    await db.notifications.update(Number(id), {
        hidden: 1,
        read: 1
    });

    return true;
}

export async function clearNotificationHistory(
    accountId = null
) {
    const personal = await db.notifications
        .filter(item =>
            item.status !== 'scheduled' &&
            !item.hidden
        )
        .modify({
            hidden: 1,
            read: 1
        });

    const shared =
        await changeCachedSharedNotifications({
            accountId,
            hide: true
        });

    return personal + shared;
}
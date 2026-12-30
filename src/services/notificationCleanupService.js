import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { db } from './database';

function isEligible(item, days, now) {
    const eligible =
        item.status === 'cancelled' ||
        item.status === 'unconfirmed' ||
        (
            item.status === 'delivered' &&
            Number(item.read) === 1
        );

    if (!eligible) return false;

    const date = new Date(
        item.cancelledAt ||
        item.deliveredAt ||
        item.scheduledAt ||
        item.createdAt
    ).getTime();

    if (!Number.isFinite(date) || date > now) {
        return false;
    }

    if (days === 'all') return true;

    return date <= now - Number(days) * 86400000;
}

export async function getCleanupCandidates(days = '30') {
    if (!['7', '30', '90', 'all'].includes(String(days))) {
        throw new Error('Periodo no válido.');
    }

    const now = Date.now();

    const records = await db.notifications.toArray();

    let pendingIds = new Set();

    if (Capacitor.isNativePlatform()) {
        const pending = await LocalNotifications.getPending();

        pendingIds = new Set(
            pending.notifications.map(item => Number(item.id))
        );
    }

    return records.filter(item =>
        isEligible(item, days, now) &&
        !pendingIds.has(Number(item.nativeId))
    );
}

export async function getNotificationCleanupPreview(
    days = '30'
) {
    const records = await getCleanupCandidates(days);

    const bytes = new TextEncoder()
        .encode(JSON.stringify(records)).length;

    return {
        count: records.length,
        bytes: records.length ? bytes : 0,
        cancelled: records.filter(
            item => item.status === 'cancelled'
        ).length,
        delivered: records.filter(
            item => item.status === 'delivered'
        ).length,
        unconfirmed: records.filter(
            item => item.status === 'unconfirmed'
        ).length
    };
}

export async function cleanNotificationHistory(
    days = '30'
) {
    const records = await getCleanupCandidates(days);

    if (!records.length) return 0;

    const nativeIds = new Set(
        records.map(item => Number(item.nativeId))
    );

    if (Capacitor.isNativePlatform()) {
        const delivered =
            await LocalNotifications.getDeliveredNotifications();

        const removable = delivered.notifications.filter(
            item => nativeIds.has(Number(item.id))
        );

        if (removable.length) {
            await LocalNotifications.removeDeliveredNotifications({
                notifications: removable
            });
        }
    }

    return await db.transaction(
        'rw',
        db.notifications,
        async () => {
            let deleted = 0;

            for (const record of records) {
                const current = await db.notifications.get(
                    record.id
                );

                if (
                    current &&
                    current.nativeId === record.nativeId &&
                    current.createdAt === record.createdAt &&
                    isEligible(current, days, Date.now())
                ) {
                    await db.notifications.delete(current.id);
                    deleted++;
                }
            }

            return deleted;
        }
    );
}
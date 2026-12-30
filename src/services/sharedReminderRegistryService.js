import { db } from './database';

export function isNativeSharedReminder(notification) {
    return notification?.extra?.type === 'sharedReminder';
}

function getReminderData(notification) {
    const extra = notification.extra;
    const nativeId = Number(notification.id);

    const scheduledTime = new Date(
        extra.scheduledAt || notification.schedule?.at
    ).getTime();

    if (
        !Number.isInteger(nativeId) ||
        nativeId <= 0 ||
        !extra.accountId ||
        !extra.coupleId ||
        !extra.sourceId ||
        !extra.reminderKey ||
        !['special_date', 'letter'].includes(extra.kind) ||
        !Number.isFinite(scheduledTime)
    ) {
        throw new Error('Recordatorio compartido inválido.');
    }

    return {
        id: `shared:${extra.accountId}:${extra.coupleId}:reminder:${nativeId}`,

        nativeId,

        accountId: extra.accountId,
        coupleId: extra.coupleId,
        sourceId: extra.sourceId,
        kind: extra.kind,

        shared: true,
        localReminder: true,

        reminderKey: extra.reminderKey,

        type: extra.kind === 'letter'
            ? 'sharedLetter'
            : 'sharedSpecialDate',

        title: extra.displayTitle ||
            notification.title ||
            'Nuestro espacio',

        body: extra.displayBody ||
            notification.body ||
            '',

        scheduledAt: new Date(
            scheduledTime
        ).toISOString()
    };
}

export async function registerSharedReminderRecord(
    notification,
    status = 'scheduled'
) {
    const data = getReminderData(notification);
    const now = new Date().toISOString();

    return db.transaction(
        'rw',
        db.sharedNotificationInbox,

        async () => {
            const existing =
                await db.sharedNotificationInbox.get(data.id);

            if (
                existing?.status === 'delivered' &&
                status === 'scheduled'
            ) {
                return existing;
            }

            const row = {
                ...existing,
                ...data,

                status,

                read: existing?.read ?? 0,
                hidden: existing?.hidden ?? 0,

                createdAt:
                    existing?.createdAt || now,

                deliveredAt:
                    status === 'delivered'
                        ? existing?.deliveredAt || now
                        : null,

                readAt: existing?.readAt || null,
                cancelledAt: null,

                pendingRead: 0,
                pendingDismiss: 0,
                preview: null
            };

            await db.sharedNotificationInbox.put(row);

            return row;
        }
    );
}

export async function cancelSharedReminderRecord(
    nativeId
) {
    return db.sharedNotificationInbox
        .filter(row =>
            row.localReminder === true &&
            Number(row.nativeId) === Number(nativeId) &&
            row.status === 'scheduled'
        )
        .modify({
            status: 'cancelled',
            cancelledAt: new Date().toISOString()
        });
}

export async function markSharedRemindersUnconfirmed(
    pendingIds
) {
    const ids = new Set(
        [...pendingIds].map(Number)
    );

    const now = Date.now();
    const tolerance = 5 * 60 * 1000;

    return db.sharedNotificationInbox
        .filter(row => {
            if (
                !row.localReminder ||
                row.status !== 'scheduled'
            ) {
                return false;
            }

            const scheduledTime =
                Date.parse(row.scheduledAt);

            if (!Number.isFinite(scheduledTime)) {
                return false;
            }

            const elapsed = now - scheduledTime;

            return elapsed >= 0 && (
                !ids.has(Number(row.nativeId)) ||
                elapsed >= tolerance
            );
        })
        .modify({
            status: 'unconfirmed'
        });
}
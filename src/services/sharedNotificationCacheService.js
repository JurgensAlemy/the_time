import { db } from './database';
import { supabase } from './supabaseClient';

import {
    getAccountSession,
    getLastKnownAccountId
} from './authService';

import { getCoupleStatus } from './coupleService';
import { isNetworkConnected } from './networkService';
import { getSharedMomentPhoto } from './sharedSpaceService';
import { letterTemplates } from './letterTemplates';

import {
    markSharedNotificationAsRead,
    dismissSharedNotification
} from './sharedNotificationService';

const syncLocks = new Map();

function assertAccount(accountId) {
    if (
        !accountId ||
        getLastKnownAccountId() !== accountId
    ) {
        throw new Error('La cuenta ha cambiado.');
    }
}

function localId(accountId, coupleId, remoteId) {
    return `shared:${accountId}:${coupleId}:${remoteId}`;
}

function formatDate(value) {
    if (!value) return '';

    return new Date(`${value}T12:00:00`)
        .toLocaleDateString('es-PE', {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
}

function presentation(row) {
    switch (row.kind) {

        case 'moment':
            return {
                type: 'sharedMoment',
                title: 'Un nuevo recuerdo juntos',
                body: row.entity_title
            };

        case 'wish':
            return {
                type: 'sharedWish',
                title: 'Un nuevo deseo por cumplir',
                body: row.entity_title
            };

        case 'special_date':
            return {
                type: 'sharedSpecialDate',
                title: 'Una nueva fecha especial',
                body: row.entity_title
            };

        case 'letter': {
            const sealed =
                row.opens_at &&
                Date.parse(row.opens_at) >
                Date.parse(row.created_at);

            return {
                type: 'sharedLetter',

                title: sealed
                    ? 'Tienes una carta sellada'
                    : 'Te han enviado una carta',

                body: sealed
                    ? `${row.entity_title}. Fecha de apertura: ${formatDate(row.open_date)}.`
                    : row.entity_title
            };
        }

        default:
            return {
                type: 'system',
                title: 'Nuestro espacio',
                body: row.entity_title
            };
    }
}

function toLocal(row, previous) {
    const createdAt =
        new Date(row.created_at).toISOString();

    const readAt =
        row.read_at ||
        previous?.readAt ||
        null;

    const dismissedAt =
        row.dismissed_at ||
        previous?.dismissedAt ||
        null;

    return {
        id: localId(
            row.recipient_id,
            row.couple_id,
            row.id
        ),

        remoteId: row.id,
        accountId: row.recipient_id,
        coupleId: row.couple_id,
        authorId: row.author_id,

        shared: true,
        sourceId: row.entity_id,
        kind: row.kind,

        ...presentation(row),

        preview: dismissedAt
            ? null
            : previous?.preview ?? null,

        status: 'delivered',

        openDate: row.open_date,
        opensAt: row.opens_at,

        createdAt,
        scheduledAt: createdAt,
        deliveredAt: createdAt,

        read: readAt ? 1 : 0,
        hidden: dismissedAt ? 1 : 0,

        readAt,
        dismissedAt,

        pendingRead:
            previous?.pendingRead && !row.read_at
                ? 1
                : 0,

        pendingDismiss:
            previous?.pendingDismiss && !row.dismissed_at
                ? 1
                : 0
    };
}

async function getCachedScope(accountId) {
    const scope =
        await db.sharedNotificationScopes.get(accountId);

    if (!scope?.coupleId) return null;

    const space = await db.sharedCouples.get([
        accountId,
        scope.coupleId
    ]);

    if (space?.status === 'ended') {
        return null;
    }

    return scope;
}

export async function getCachedSharedNotifications(accountId) {
    if (
        !accountId ||
        getLastKnownAccountId() !== accountId
    ) {
        return [];
    }

    return db.transaction(
        'r',
        db.sharedNotificationInbox,
        db.sharedNotificationScopes,
        db.sharedCouples,

        async () => {
            const scope = await getCachedScope(accountId);

            if (!scope) return [];

            const rows = await db.sharedNotificationInbox
                .where('[accountId+coupleId]')
                .equals([
                    accountId,
                    scope.coupleId
                ])
                .toArray();

            if (getLastKnownAccountId() !== accountId) {
                return [];
            }

            return rows.filter(row => !row.hidden);
        }
    );
}


export async function changeCachedSharedNotifications({
    accountId,
    notificationId = null,
    hide = false
}) {
    if (!accountId && !notificationId) {
        return 0;
    }

    assertAccount(accountId);

    const now = new Date().toISOString();

    return db.transaction(
        'rw',
        db.sharedNotificationInbox,
        db.sharedNotificationScopes,
        db.sharedCouples,

        async () => {
            assertAccount(accountId);

            const scope = await getCachedScope(accountId);

            if (!scope) return 0;

            const rows = await db.sharedNotificationInbox
                .where('[accountId+coupleId]')
                .equals([
                    accountId,
                    scope.coupleId
                ])
                .toArray();

            let changed = 0;

            for (const row of rows) {
                if (
                    row.hidden ||
                    row.status === 'scheduled' ||
                    (
                        notificationId &&
                        row.id !== notificationId
                    ) ||
                    (
                        !hide &&
                        (
                            row.status !== 'delivered' ||
                            row.read
                        )
                    )
                ) {
                    continue;
                }

                await db.sharedNotificationInbox.update(
                    row.id,
                    {
                        read: 1,
                        readAt: row.readAt || now,

                        pendingRead: row.localReminder
                            ? 0
                            : (
                                row.pendingRead || !row.read
                                    ? 1
                                    : 0
                            ),

                        ...(hide ? {
                            hidden: 1,
                            dismissedAt: now,
                            pendingDismiss: row.localReminder ? 0 : 1,
                            preview: null
                        } : {})
                    }
                );

                changed++;
            }

            assertAccount(accountId);

            return changed;
        }
    );
}


async function fetchRemoteNotifications({
    accountId,
    coupleId
}) {
    const rows = [];
    let cursor = null;

    while (true) {
        assertAccount(accountId);

        let query = supabase
            .from('shared_notifications')
            .select('*')
            .eq('recipient_id', accountId)
            .eq('couple_id', coupleId)
            .order('id', { ascending: true })
            .limit(100);

        if (cursor) {
            query = query.gt('id', cursor);
        }

        const { data, error } = await query;

        if (error) throw error;

        const page = data ?? [];

        rows.push(...page);

        if (page.length < 100) break;

        cursor = page[page.length - 1].id;
    }

    assertAccount(accountId);

    return rows;
}


async function performSync(accountId) {
    if (!(await isNetworkConnected())) {
        return;
    }

    const session = await getAccountSession();

    if (session?.user?.id !== accountId) {
        return;
    }

    assertAccount(accountId);

    const status = await getCoupleStatus();

    assertAccount(accountId);

    if (
        !status ||
        typeof status.linked !== 'boolean' ||
        (status.linked && !status.couple_id)
    ) {
        throw new Error('Vinculación no verificable.');
    }

    const coupleId =
        status.linked
            ? status.couple_id
            : null;

    await db.transaction(
        'rw',
        db.sharedNotificationScopes,
        async () => {
            assertAccount(accountId);

            await db.sharedNotificationScopes.put({
                accountId,
                coupleId,
                verifiedAt: new Date().toISOString()
            });

            assertAccount(accountId);
        }
    );

    if (!coupleId) return;

    const context = {
        accountId,
        coupleId
    };

    const pendingRows =
        await db.sharedNotificationInbox
            .where('[accountId+coupleId]')
            .equals([accountId, coupleId])
            .filter(row =>
                !row.localReminder &&
                (
                    row.pendingRead ||
                    row.pendingDismiss
                )
            )
            .toArray();

    for (const row of pendingRows) {
        assertAccount(accountId);

        if (row.pendingDismiss) {
            await dismissSharedNotification({
                ...context,
                notificationId: row.remoteId
            });

        } else if (row.pendingRead) {
            await markSharedNotificationAsRead({
                ...context,
                notificationId: row.remoteId
            });
        }
    }

    const remote =
        await fetchRemoteNotifications(context);

    await db.transaction(
        'rw',
        db.sharedNotificationInbox,
        db.sharedNotificationScopes,

        async () => {
            assertAccount(accountId);

            const scope =
                await db.sharedNotificationScopes.get(
                    accountId
                );

            if (scope?.coupleId !== coupleId) {
                return;
            }

            const existing =
                await db.sharedNotificationInbox
                    .where('[accountId+coupleId]')
                    .equals([accountId, coupleId])
                    .filter(row => !row.localReminder)
                    .toArray();

            const previousById = new Map(
                existing.map(row => [
                    row.remoteId,
                    row
                ])
            );

            const rows = remote.map(row =>
                toLocal(
                    row,
                    previousById.get(row.id)
                )
            );

            const remoteIds = new Set(
                remote.map(row => row.id)
            );

            const removed = existing
                .filter(row =>
                    !remoteIds.has(row.remoteId)
                )
                .map(row => row.id);

            if (removed.length) {
                await db.sharedNotificationInbox
                    .bulkDelete(removed);
            }

            if (rows.length) {
                await db.sharedNotificationInbox
                    .bulkPut(rows);
            }

            assertAccount(accountId);
        }
    );
}


export async function syncSharedNotificationInbox(
    accountId
) {
    if (!accountId) return;

    if (syncLocks.has(accountId)) {
        return syncLocks.get(accountId);
    }

    const promise = performSync(accountId);

    syncLocks.set(accountId, promise);

    try {
        return await promise;

    } finally {
        syncLocks.delete(accountId);
    }
}

async function findPreviewRow(item) {
    assertAccount(item.accountId);

    const scope = await getCachedScope(
        item.accountId
    );

    if (scope?.coupleId !== item.coupleId) {
        return null;
    }

    const row = await db.sharedNotificationInbox
        .get(item.id);

    if (
        !row ||
        row.hidden ||
        row.accountId !== item.accountId ||
        row.coupleId !== item.coupleId ||
        row.sourceId !== item.sourceId ||
        row.kind !== item.kind ||
        row.authorId !== item.authorId
    ) {
        return null;
    }

    assertAccount(item.accountId);

    return row;
}

export async function getCachedSharedNotificationPreview(item) {
    if (
        !item?.shared ||
        getLastKnownAccountId() !== item.accountId
    ) {
        return null;
    }

    return db.transaction(
        'r',
        db.sharedNotificationInbox,
        db.sharedNotificationScopes,
        db.sharedCouples,

        async () => {
            const row = await findPreviewRow(item);

            return row?.preview ?? null;
        }
    );
}

async function saveNotificationPreview(item, preview) {
    return db.transaction(
        'rw',
        db.sharedNotificationInbox,
        db.sharedNotificationScopes,
        db.sharedCouples,

        async () => {
            const row = await findPreviewRow(item);

            if (!row) return false;

            if (!preview && !row.preview) {
                return true;
            }

            await db.sharedNotificationInbox.update(
                row.id,
                {
                    preview: preview
                        ? {
                            ...preview,
                            savedAt: Date.now()
                        }
                        : null
                }
            );

            // Limitar el espacio ocupado por miniaturas.
            if (preview?.photo instanceof Blob) {
                const photos =
                    await db.sharedNotificationInbox
                        .where('[accountId+coupleId]')
                        .equals([
                            item.accountId,
                            item.coupleId
                        ])
                        .filter(record =>
                            record.preview?.photo instanceof Blob
                        )
                        .toArray();

                photos.sort(
                    (a, b) =>
                        b.preview.savedAt -
                        a.preview.savedAt
                );

                for (const old of photos.slice(60)) {
                    await db.sharedNotificationInbox.update(
                        old.id,
                        { preview: null }
                    );
                }
            }

            assertAccount(item.accountId);

            return true;
        }
    );
}

async function createNotificationThumbnail(photo) {
    if (
        !(photo instanceof Blob) ||
        photo.size === 0
    ) {
        return null;
    }

    const url = URL.createObjectURL(photo);

    try {
        const image = new Image();

        image.src = url;
        await image.decode();

        const scale = Math.min(
            1,
            320 / Math.max(
                image.naturalWidth,
                image.naturalHeight
            )
        );

        const canvas = document.createElement('canvas');

        canvas.width = Math.max(
            1,
            Math.round(image.naturalWidth * scale)
        );

        canvas.height = Math.max(
            1,
            Math.round(image.naturalHeight * scale)
        );

        const context = canvas.getContext('2d');

        if (!context) return null;

        context.drawImage(
            image,
            0,
            0,
            canvas.width,
            canvas.height
        );

        const thumbnail = await new Promise(resolve => {
            canvas.toBlob(
                resolve,
                'image/jpeg',
                0.72
            );
        });

        return thumbnail &&
            thumbnail.size > 0 &&
            thumbnail.size <= 128 * 1024
            ? thumbnail
            : null;

    } finally {
        URL.revokeObjectURL(url);
    }
}

export async function refreshSharedNotificationPreview(item) {
    if (
        !item?.shared ||
        !['moment', 'letter'].includes(item.kind) ||
        !supabase
    ) {
        return null;
    }

    const cached =
        await getCachedSharedNotificationPreview(item);

    if (!(await isNetworkConnected())) {
        return cached;
    }

    const session = await getAccountSession();

    if (session?.user?.id !== item.accountId) {
        return null;
    }

    assertAccount(item.accountId);

    const scope = await getCachedScope(item.accountId);

    if (scope?.coupleId !== item.coupleId) {
        return null;
    }

    let preview = null;

    // Recuerdos: consultar únicamente la fotografía.
    if (item.kind === 'moment') {
        const { data, error } = await supabase
            .from('shared_moments')
            .select('photo_path')
            .eq('id', item.sourceId)
            .eq('couple_id', item.coupleId)
            .eq('author_id', item.authorId)
            .is('deleted_at', null)
            .maybeSingle();

        if (error) throw error;

        assertAccount(item.accountId);

        const photoPath = data?.photo_path;

        if (photoPath) {
            if (
                cached?.photoPath === photoPath &&
                cached.photo instanceof Blob
            ) {
                return getCachedSharedNotificationPreview(item);
            }

            const moment = await db.sharedMoments.get(
                JSON.stringify([
                    item.accountId,
                    item.coupleId,
                    item.sourceId
                ])
            );

            // Aprovechar la fotografía original
            // si ya fue descargada anteriormente.
            const photo =
                moment?.snapshot?.photo_path === photoPath &&
                    moment.cachedPhoto instanceof Blob
                    ? moment.cachedPhoto
                    : await getSharedMomentPhoto(
                        photoPath,
                        {
                            expectedAccountId: item.accountId,
                            expectedCoupleId: item.coupleId
                        }
                    );

            const thumbnail =
                await createNotificationThumbnail(photo);

            if (thumbnail) {
                preview = {
                    kind: 'moment',
                    photoPath,
                    photo: thumbnail
                };
            }
        }
    }

    // Cartas: consultar solamente el diseño del sobre.
    if (item.kind === 'letter') {
        const { data, error } = await supabase
            .from('shared_letters')
            .select('template_id')
            .eq('id', item.sourceId)
            .eq('couple_id', item.coupleId)
            .eq('recipient_id', item.accountId)
            .eq('author_id', item.authorId)
            .maybeSingle();

        if (error) throw error;

        assertAccount(item.accountId);

        if (
            letterTemplates.some(template =>
                template.id === data?.template_id
            )
        ) {
            if (
                cached?.templateId === data.template_id
            ) {
                return getCachedSharedNotificationPreview(item);
            }

            preview = {
                kind: 'letter',
                templateId: data.template_id
            };
        }
    }

    assertAccount(item.accountId);

    const saved = await saveNotificationPreview(
        item,
        preview
    );

    return saved
        ? getCachedSharedNotificationPreview(item)
        : null;
}
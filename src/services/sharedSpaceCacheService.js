import { db } from './database';

import {
    getAccountSession,
    getLastKnownAccountId
} from './authService';

function assertAccount(accountId) {
    if (
        !accountId ||
        getLastKnownAccountId() !== accountId
    ) {
        throw new Error('La cuenta ha cambiado.');
    }
}

async function verifySession(accountId) {
    const session = await getAccountSession();

    if (session?.user?.id !== accountId) {
        throw new Error('La cuenta ha cambiado.');
    }

    assertAccount(accountId);
}

export async function saveSharedMomentSnapshot({
    accountId,
    coupleId,
    moments
}) {
    await verifySession(accountId);

    if (!coupleId || !Array.isArray(moments)) {
        throw new Error('Datos compartidos inválidos.');
    }

    if (
        moments.some(moment =>
            !moment.id ||
            moment.couple_id !== coupleId ||
            moment.deleted_at
        )
    ) {
        throw new Error('Recuerdos de otra vinculación.');
    }

    const now = new Date().toISOString();

    const rows = moments.map(moment => ({
        id: JSON.stringify([
            accountId,
            coupleId,
            moment.id
        ]),

        remoteId: moment.id,
        accountId,
        coupleId,

        authorId: moment.author_id,
        date: moment.date,
        updatedAt: moment.updated_at,
        syncStatus: 'synced',

        snapshot: {
            id: moment.id,
            couple_id: moment.couple_id,
            author_id: moment.author_id,
            title: moment.title,
            description: moment.description,
            date: moment.date,
            photo_path: moment.photo_path,
            created_at: moment.created_at,
            updated_at: moment.updated_at,
            deleted_at: null
        }
    }));

    await db.transaction(
        'rw',
        db.sharedMoments,
        db.sharedCouples,
        async () => {
            assertAccount(accountId);

            const existing = await db.sharedMoments
                .where('[accountId+coupleId]')
                .equals([accountId, coupleId])
                .toArray();

            if (
                existing.some(row =>
                    row.syncStatus !== 'synced'
                )
            ) {
                throw new Error(
                    'Existen cambios locales pendientes.'
                );
            }

            const existingById = new Map(
                existing.map(row => [row.id, row])
            );

            const currentIds = new Set(
                rows.map(row => row.id)
            );

            const removedIds = existing
                .filter(row => !currentIds.has(row.id))
                .map(row => row.id);

            const changedRows = [];

            for (const row of rows) {
                const previous = existingById.get(row.id);

                if (
                    previous &&
                    JSON.stringify(previous.snapshot) ===
                    JSON.stringify(row.snapshot)
                ) {
                    continue;
                }

                if (
                    previous?.snapshot?.photo_path ===
                    row.snapshot.photo_path &&
                    previous?.cachedPhoto instanceof Blob
                ) {
                    row.cachedPhoto = previous.cachedPhoto;
                }

                changedRows.push(row);
            }

            if (removedIds.length) {
                await db.sharedMoments.bulkDelete(removedIds);
            }

            if (changedRows.length) {
                await db.sharedMoments.bulkPut(changedRows);
            }

            const previous = await db.sharedCouples.get([
                accountId,
                coupleId
            ]);

            await db.sharedCouples.put({
                ...previous,
                accountId,
                coupleId,
                status: previous?.status ?? 'unknown',
                updatedAt: now,
                momentSnapshotAt: now
            });

            assertAccount(accountId);
        }
    );
}

export async function getCachedSharedMoments({
    accountId,
    coupleId
}) {
    await verifySession(accountId);

    if (!coupleId) {
        throw new Error('Vinculación inválida.');
    }

    const result = await db.transaction(
        'r',
        db.sharedMoments,
        db.sharedCouples,
        async () => {
            const couple = await db.sharedCouples.get([
                accountId,
                coupleId
            ]);

            const rows = await db.sharedMoments
                .where('[accountId+coupleId]')
                .equals([accountId, coupleId])
                .toArray();

            return {
                cachedAt: couple?.momentSnapshotAt ?? null,

                photos: rows
                    .filter(row => row.cachedPhoto instanceof Blob)
                    .map(row => ({
                        momentId: row.remoteId,
                        photo: row.cachedPhoto
                    })),

                moments: rows
                    .map(row => row.snapshot)
                    .filter(Boolean)
                    .sort((a, b) =>
                        String(b.date).localeCompare(
                            String(a.date)
                        ) ||
                        String(b.created_at).localeCompare(
                            String(a.created_at)
                        )
                    )
            };
        }
    );

    assertAccount(accountId);

    return result;
}

export async function saveCachedSharedMomentPhoto({
    accountId,
    photoPath,
    photo
}) {
    await verifySession(accountId);

    if (
        !(photo instanceof Blob) ||
        photo.size === 0 ||
        photo.size > 5 * 1024 * 1024
    ) {
        return false;
    }

    const parts = String(photoPath ?? '').split('/');

    if (parts.length !== 4) return false;

    const [coupleId, authorId, momentId] = parts;

    const id = JSON.stringify([
        accountId,
        coupleId,
        momentId
    ]);

    return db.transaction(
        'rw',
        db.sharedMoments,
        async () => {
            assertAccount(accountId);

            const row = await db.sharedMoments.get(id);

            if (
                !row ||
                row.accountId !== accountId ||
                row.coupleId !== coupleId ||
                row.authorId !== authorId ||
                row.snapshot?.photo_path !== photoPath
            ) {
                return false;
            }

            if (row.cachedPhoto instanceof Blob) {
                return true;
            }

            await db.sharedMoments.update(id, {
                cachedPhoto: photo
            });

            assertAccount(accountId);

            return true;
        }
    );
}


export async function saveSharedCoupleState({
    accountId,
    status
}) {
    await verifySession(accountId);

    if (
        !status ||
        typeof status.linked !== 'boolean' ||
        (status.linked && !status.couple_id)
    ) {
        return;
    }

    const now = new Date().toISOString();

    await db.transaction(
        'rw',
        db.sharedCouples,
        db.sharedOperations,
        async () => {
            assertAccount(accountId);

            const existing = await db.sharedCouples
                .where('accountId')
                .equals(accountId)
                .toArray();

            for (const item of existing) {
                if (
                    item.status !== 'ended' &&
                    (
                        !status.linked ||
                        item.coupleId !== status.couple_id
                    )
                ) {
                    await db.sharedCouples.update(
                        [accountId, item.coupleId],
                        {
                            status: 'ended',
                            endedAt: now,
                            updatedAt: now
                        }
                    );

                    await db.sharedOperations
                        .where('[accountId+coupleId]')
                        .equals([accountId, item.coupleId])
                        .delete();
                }
            }

            if (status.linked) {
                const previous = await db.sharedCouples.get([
                    accountId,
                    status.couple_id
                ]);

                await db.sharedCouples.put({
                    ...previous,

                    accountId,
                    coupleId: status.couple_id,
                    status: 'active',

                    partnerName:
                        status.partner?.display_name ||
                        previous?.partnerName ||
                        'Tu persona especial',

                    linkedAt: status.created_at ?? null,
                    updatedAt: now
                });
            }

            assertAccount(accountId);
        }
    );
}


export async function getCachedSharedSpaces(accountId) {
    await verifySession(accountId);

    const spaces = await db.sharedCouples
        .where('accountId')
        .equals(accountId)
        .toArray();

    assertAccount(accountId);

    return spaces
        .filter(space => Boolean(
            space.momentSnapshotAt ||
            space.planSnapshotAt?.wish ||
            space.planSnapshotAt?.special_date ||
            space.letterSnapshotAt
        ))
        .sort((a, b) =>
            Number(b.status === 'active') -
            Number(a.status === 'active') ||
            String(b.updatedAt).localeCompare(
                String(a.updatedAt)
            )
        );
}

export async function finalizeCachedSharedSpace({
    accountId,
    coupleId
}) {
    await verifySession(accountId);

    if (!coupleId) {
        throw new Error('Vinculación inválida.');
    }

    await db.transaction(
        'rw',
        db.sharedCouples,
        db.sharedOperations,
        async () => {
            assertAccount(accountId);

            const space = await db.sharedCouples.get([
                accountId,
                coupleId
            ]);

            if (space && space.status !== 'ended') {
                const now = new Date().toISOString();

                await db.sharedCouples.update(
                    [accountId, coupleId],
                    {
                        status: 'ended',
                        endedAt: now,
                        updatedAt: now
                    }
                );
            }

            await db.sharedOperations
                .where('[accountId+coupleId]')
                .equals([accountId, coupleId])
                .delete();

            assertAccount(accountId);
        }
    );
}
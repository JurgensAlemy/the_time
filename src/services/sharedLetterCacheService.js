import { db } from './database';

import {
    getAccountSession,
    getLastKnownAccountId
} from './authService';

import {
    getSharedLetters,
    sendSharedLetter,
    openSharedLetter,
    rejectSharedLetter,
    cleanSharedLetterValues,
    sharedLetterToView
} from './sharedLetterService';

import {
    isNetworkConnected
} from './networkService';

const syncLocks = new Map();

function assertAccount(accountId) {
    if (
        !accountId ||
        getLastKnownAccountId() !== accountId
    ) {
        throw new Error('La cuenta ha cambiado.');
    }
}

async function verifyAccount(accountId) {
    const session = await getAccountSession();

    if (session?.user?.id !== accountId) {
        throw new Error('La cuenta ha cambiado.');
    }

    assertAccount(accountId);
}

function localId(accountId, coupleId, remoteId) {
    return JSON.stringify([
        accountId,
        coupleId,
        remoteId
    ]);
}

async function assertActiveCouple(accountId, coupleId) {
    const space = await db.sharedCouples.get([
        accountId,
        coupleId
    ]);

    if (space?.status !== 'active') {
        throw new Error(
            'Esta vinculación ya no está activa.'
        );
    }
}

export async function getLocalSharedLetters({
    accountId,
    coupleId
}) {
    assertAccount(accountId);

    const rows = await db.sharedLetters
        .where('[accountId+coupleId]')
        .equals([accountId, coupleId])
        .toArray();

    assertAccount(accountId);

    return rows.sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
    );
}

export async function saveSharedLetterDraft({
    accountId,
    coupleId,
    letterId = null,
    values
}) {
    await verifyAccount(accountId);

    const remoteId = letterId || crypto.randomUUID();

    const id = localId(
        accountId,
        coupleId,
        remoteId
    );

    return db.transaction(
        'rw',
        db.sharedLetters,
        db.sharedCouples,
        async () => {
            assertAccount(accountId);

            await assertActiveCouple(
                accountId,
                coupleId
            );

            const previous =
                await db.sharedLetters.get(id);

            if (
                previous &&
                previous.localState !== 'draft'
            ) {
                throw new Error(
                    'Esta carta ya está preparada para enviarse.'
                );
            }

            if (letterId && !previous) {
                throw new Error(
                    'El borrador ya no existe.'
                );
            }

            const draft = cleanSharedLetterValues({
                ...values,
                openTimezone:
                    previous?.draft?.openTimezone ||
                    values.openTimezone
            });

            const now = new Date().toISOString();

            await db.sharedLetters.put({
                id,
                remoteId,
                accountId,
                coupleId,

                localState: 'draft',

                draft,

                createdAt: previous?.createdAt || now,
                updatedAt: now
            });

            await db.sharedCouples.update(
                [accountId, coupleId],
                { letterSnapshotAt: now }
            );

            assertAccount(accountId);

            return remoteId;
        }
    );
}

export async function queueSharedLetter({
    accountId,
    coupleId,
    letterId
}) {
    await verifyAccount(accountId);

    return db.transaction(
        'rw',
        db.sharedLetters,
        db.sharedCouples,
        async () => {
            assertAccount(accountId);

            await assertActiveCouple(
                accountId,
                coupleId
            );

            const id = localId(
                accountId,
                coupleId,
                letterId
            );

            const row = await db.sharedLetters.get(id);

            if (row?.localState !== 'draft') {
                throw new Error(
                    'Este borrador ya no está disponible.'
                );
            }

            await db.sharedLetters.update(id, {
                localState: 'queued',
                updatedAt: new Date().toISOString(),
                attemptedAt: null,
                lastError: null
            });

            assertAccount(accountId);
        }
    );
}

export async function discardSharedLetter({
    accountId,
    coupleId,
    letterId
}) {
    await verifyAccount(accountId);

    const id = localId(
        accountId,
        coupleId,
        letterId
    );

    await db.transaction(
        'rw',
        db.sharedLetters,
        async () => {
            assertAccount(accountId);

            const row = await db.sharedLetters.get(id);

            if (!row) return;

            const cancellable =
                row.localState === 'draft' ||
                (
                    row.localState === 'queued' &&
                    !row.attemptedAt
                );

            if (!cancellable) {
                throw new Error(
                    'Primero se debe confirmar si la carta fue enviada.'
                );
            }

            await db.sharedLetters.delete(id);

            assertAccount(accountId);
        }
    );
}

async function rememberRemoteLetters({
    accountId,
    letters
}) {
    await verifyAccount(accountId);

    await db.transaction(
        'rw',
        db.sharedLetters,
        db.sharedCouples,
        async () => {
            assertAccount(accountId);

            const now = new Date().toISOString();

            for (const letter of letters) {
                const own =
                    letter.author_id === accountId;

                const received =
                    letter.recipient_id === accountId;

                if (
                    !letter.id ||
                    !letter.couple_id ||
                    (!own && !received)
                ) {
                    throw new Error(
                        'Carta de otra cuenta.'
                    );
                }

                const id = localId(
                    accountId,
                    letter.couple_id,
                    letter.id
                );

                const previous =
                    await db.sharedLetters.get(id);

                const {
                    content: remoteContent,
                    ...snapshot
                } = letter;

                if (
                    !snapshot.opened_at &&
                    !snapshot.rejected_at
                ) {
                    snapshot.opened_at =
                        previous?.snapshot?.opened_at ||
                        null;

                    snapshot.rejected_at =
                        previous?.snapshot?.rejected_at ||
                        null;
                }

                const contentAllowed =
                    own ||
                    (
                        received &&
                        snapshot.opened_at &&
                        !snapshot.rejected_at
                    );

                const content = contentAllowed
                    ? (
                        remoteContent ??
                        previous?.content ??
                        (
                            own
                                ? previous?.draft?.content
                                : null
                        ) ??
                        null
                    )
                    : null;

                const unchanged =
                    previous?.localState === 'synced' &&
                    previous.content === content &&
                    JSON.stringify(previous.snapshot) ===
                    JSON.stringify(snapshot);

                if (!unchanged) {
                    await db.sharedLetters.put({
                        id,

                        accountId,
                        coupleId: letter.couple_id,
                        remoteId: letter.id,

                        localState: 'synced',

                        snapshot,
                        content,

                        createdAt: letter.created_at,
                        updatedAt: now
                    });
                }

                const coupleKey = [
                    accountId,
                    letter.couple_id
                ];

                const space = await db.sharedCouples
                    .get(coupleKey);

                if (!space) {
                    await db.sharedCouples.put({
                        accountId,
                        coupleId: letter.couple_id,

                        status: 'ended',

                        partnerName: own
                            ? letter.recipient_name
                            : letter.sender_name,

                        letterSnapshotAt: now,
                        updatedAt: now
                    });
                } else if (!space.letterSnapshotAt) {
                    await db.sharedCouples.update(
                        coupleKey,
                        { letterSnapshotAt: now }
                    );
                }
            }

            assertAccount(accountId);
        }
    );
}

async function syncLetters({
    accountId,
    activeCoupleId,
    force
}) {
    await verifyAccount(accountId);

    if (!(await isNetworkConnected())) {
        return;
    }

    // Primero reconciliamos posibles envíos
    // que llegaron antes de perder la conexión.
    const remoteLetters = await getSharedLetters({
        accountId
    });

    await rememberRemoteLetters({
        accountId,
        letters: remoteLetters
    });

    if (!activeCoupleId) return;

    const rows = await getLocalSharedLetters({
        accountId,
        coupleId: activeCoupleId
    });

    for (const row of rows) {
        if (row.localState !== 'queued') {
            continue;
        }

        const pending = await db.transaction(
            'rw',
            db.sharedLetters,
            db.sharedCouples,
            async () => {
                assertAccount(accountId);

                const space = await db.sharedCouples.get([
                    accountId,
                    activeCoupleId
                ]);

                if (space?.status !== 'active') {
                    return null;
                }

                const latest =
                    await db.sharedLetters.get(row.id);

                if (latest?.localState !== 'queued') {
                    return null;
                }

                if (
                    !force &&
                    latest.attemptedAt &&
                    Date.now() -
                    Date.parse(latest.attemptedAt)
                    < 30000
                ) {
                    return null;
                }

                await db.sharedLetters.update(
                    row.id,
                    {
                        attemptedAt:
                            new Date().toISOString()
                    }
                );

                return latest;
            }
        );

        if (!pending) continue;

        try {
            const sent = await sendSharedLetter({
                accountId,
                coupleId: activeCoupleId,

                letterId: pending.remoteId,

                values: pending.draft
            });

            if (sent?.id !== pending.remoteId) {
                throw new Error(
                    'No se confirmó el envío de la carta.'
                );
            }

            await rememberRemoteLetters({
                accountId,

                letters: [{
                    ...sent,
                    content: pending.draft.content
                }]
            });

        } catch (error) {
            assertAccount(accountId);

            await db.transaction(
                'rw',
                db.sharedLetters,
                async () => {
                    assertAccount(accountId);

                    const current =
                        await db.sharedLetters.get(row.id);

                    if (current?.localState === 'queued') {
                        await db.sharedLetters.update(
                            row.id,
                            {
                                lastError:
                                    error.message ||
                                    'Envío pendiente.'
                            }
                        );
                    }
                }
            );
        }
    }
}

export async function syncSharedLetters({
    accountId,
    activeCoupleId = null,
    force = false
}) {
    const existing = syncLocks.get(accountId);

    if (existing) return existing;

    const task = syncLetters({
        accountId,
        activeCoupleId,
        force
    });

    syncLocks.set(accountId, task);

    try {
        return await task;
    } finally {
        if (syncLocks.get(accountId) === task) {
            syncLocks.delete(accountId);
        }
    }
}

export async function readSharedLetter({
    accountId,
    coupleId,
    letterId
}) {
    await verifyAccount(accountId);

    const row = await db.sharedLetters.get(
        localId(accountId, coupleId, letterId)
    );

    assertAccount(accountId);

    if (!row) {
        throw new Error('Carta no encontrada.');
    }

    if (row.draft) {
        return {
            id: row.remoteId,
            ...row.draft
        };
    }

    const letter = row.snapshot;

    const own =
        letter.author_id === accountId;

    if (!own && letter.rejected_at) {
        throw new Error(
            'Esta carta fue rechazada.'
        );
    }

    if (
        typeof row.content === 'string' &&
        (own || letter.opened_at)
    ) {
        return sharedLetterToView({
            ...letter,
            content: row.content
        });
    }

    if (!(await isNetworkConnected())) {
        throw new Error(
            'Conéctate a internet para descargar y abrir esta carta por primera vez.'
        );
    }

    const opened = await openSharedLetter({
        accountId,
        letterId
    });

    await rememberRemoteLetters({
        accountId,
        letters: [opened]
    });

    return sharedLetterToView(opened);
}

export async function rejectReceivedLetter({
    accountId,
    coupleId,
    letterId
}) {
    await verifyAccount(accountId);

    const row = await db.sharedLetters.get(
        localId(accountId, coupleId, letterId)
    );

    if (
        row?.snapshot?.recipient_id !== accountId ||
        row.snapshot.opened_at
    ) {
        throw new Error(
            'No puedes rechazar esta carta.'
        );
    }

    const rejected = await rejectSharedLetter({
        accountId,
        letterId
    });

    await rememberRemoteLetters({
        accountId,
        letters: [rejected]
    });
}
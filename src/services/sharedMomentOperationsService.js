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

function operationId(accountId, coupleId, momentId) {
    return JSON.stringify([
        accountId,
        coupleId,
        'moment',
        momentId
    ]);
}

function cleanValues(values) {
    const title = String(values?.title ?? '').trim();

    const description =
        String(values?.description ?? '').trim();

    const date = values?.date;

    if (!title || title.length > 100) {
        throw new Error(
            'El título debe tener entre 1 y 100 caracteres.'
        );
    }

    if (description.length > 3000) {
        throw new Error(
            'La descripción no puede superar 3000 caracteres.'
        );
    }

    if (
        typeof date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
        throw new Error('Selecciona una fecha válida.');
    }

    const parsed = new Date(`${date}T00:00:00Z`);

    if (
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== date
    ) {
        throw new Error('Selecciona una fecha válida.');
    }

    return { title, description, date };
}


export async function getOfflineMomentOperations({
    accountId,
    coupleId
}) {
    await verifySession(accountId);

    const rows = await db.sharedOperations
        .where('[accountId+coupleId]')
        .equals([accountId, coupleId])
        .toArray();

    assertAccount(accountId);

    return rows
        .filter(row => row.entityType === 'moment')
        .sort((a, b) =>
            a.createdAt.localeCompare(b.createdAt)
        );
}


export async function queueOfflineMoment({
    accountId,
    coupleId,
    momentId,
    operation,
    values
}) {
    await verifySession(accountId);

    if (
        !['create', 'update', 'delete'].includes(operation)
    ) {
        throw new Error('Operación inválida.');
    }

    const payload = operation === 'delete'
        ? null
        : cleanValues(values);

    const entityId = operation === 'create'
        ? crypto.randomUUID()
        : momentId;

    if (!entityId || !coupleId) {
        throw new Error('Recuerdo inválido.');
    }

    const id = operationId(
        accountId,
        coupleId,
        entityId
    );

    const now = new Date().toISOString();

    return db.transaction(
        'rw',
        db.sharedOperations,
        db.sharedMoments,
        db.sharedCouples,
        async () => {
            assertAccount(accountId);

            const space = await db.sharedCouples.get([
                accountId,
                coupleId
            ]);

            if (space?.status !== 'active') {
                throw new Error(
                    'Esta vinculación es de solo lectura.'
                );
            }

            const existing = await db.sharedOperations.get(id);

            if (existing?.attemptedAt) {
                throw new Error(
                    'Este cambio está pendiente de confirmación. Conéctate a internet para resolverlo.'
                );
            }

            if (existing?.operation === 'create') {
                if (operation === 'delete') {
                    await db.sharedOperations.delete(id);
                    assertAccount(accountId);
                    return entityId;
                }

                await db.sharedOperations.update(id, {
                    payload,
                    updatedAt: now
                });

                assertAccount(accountId);

                return entityId;
            }

            let baseUpdatedAt = null;

            if (operation !== 'create') {
                const cached = await db.sharedMoments.get(
                    JSON.stringify([
                        accountId,
                        coupleId,
                        entityId
                    ])
                );

                if (
                    !cached ||
                    cached.authorId !== accountId ||
                    cached.coupleId !== coupleId
                ) {
                    throw new Error(
                        'No puedes modificar este recuerdo.'
                    );
                }

                baseUpdatedAt =
                    existing?.baseUpdatedAt ??
                    cached.snapshot?.updated_at;

                if (!baseUpdatedAt) {
                    throw new Error(
                        'Actualiza el recuerdo antes de modificarlo.'
                    );
                }
            }

            await db.sharedOperations.put({
                id,
                accountId,
                coupleId,
                entityType: 'moment',
                entityId,
                operation,
                payload,
                baseUpdatedAt,
                status: 'pending',
                createdAt: existing?.createdAt ?? now,
                updatedAt: now
            });

            assertAccount(accountId);

            return entityId;
        }
    );
}

export async function cancelOfflineMomentOperation({
    accountId,
    coupleId,
    momentId
}) {
    await verifySession(accountId);

    const id = operationId(
        accountId,
        coupleId,
        momentId
    );

    await db.transaction(
        'rw',
        db.sharedOperations,
        async () => {
            const existing =
                await db.sharedOperations.get(id);

            if (!existing) return;

            if (
                existing.attemptedAt &&
                existing.status !== 'conflict'
            ) {
                throw new Error(
                    'No se puede deshacer un cambio pendiente de confirmación.'
                );
            }

            await db.sharedOperations.delete(id);
        }
    );
}

export async function resolveOfflineMomentConflict({
    accountId,
    coupleId,
    momentId,
    decision
}) {
    await verifySession(accountId);

    if (!['server', 'copy'].includes(decision)) {
        throw new Error('Decisión inválida.');
    }

    const id = operationId(
        accountId,
        coupleId,
        momentId
    );

    return db.transaction(
        'rw',
        db.sharedOperations,
        db.sharedCouples,
        async () => {
            assertAccount(accountId);

            const space = await db.sharedCouples.get([
                accountId,
                coupleId
            ]);

            if (space?.status !== 'active') {
                throw new Error(
                    'Esta vinculación ya no está activa.'
                );
            }

            const existing =
                await db.sharedOperations.get(id);

            if (existing?.status !== 'conflict') {
                throw new Error(
                    'El conflicto ya no está disponible.'
                );
            }

            if (decision === 'copy') {
                if (!existing.payload) {
                    throw new Error(
                        'No existe contenido para copiar.'
                    );
                }

                const entityId = crypto.randomUUID();
                const now = new Date().toISOString();

                await db.sharedOperations.add({
                    id: operationId(
                        accountId,
                        coupleId,
                        entityId
                    ),
                    accountId,
                    coupleId,
                    entityType: 'moment',
                    entityId,
                    operation: 'create',
                    payload: cleanValues(existing.payload),
                    baseUpdatedAt: null,
                    status: 'pending',
                    createdAt: now,
                    updatedAt: now
                });
            }

            await db.sharedOperations.delete(id);

            assertAccount(accountId);
        }
    );
}
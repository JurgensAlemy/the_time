import { db } from './database';
import { supabase } from './supabaseClient';
import { getCoupleStatus } from './coupleService';

import {
    getAccountSession,
    getLastKnownAccountId
} from './authService';

import {
    cleanSharedPlanValues
} from './sharedPlanService';

const syncLocks = new Map();

function assertAccount(accountId) {
    if (
        !accountId ||
        accountId !== getLastKnownAccountId()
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

function localId(accountId, coupleId, kind, entityId) {
    return JSON.stringify([
        accountId, coupleId, kind, entityId
    ]);
}

function operationId(accountId, coupleId, kind, entityId) {
    return JSON.stringify([
        accountId, coupleId, 'plan', kind, entityId
    ]);
}

function editableFields(row) {
    return {
        title: row.title,
        description: row.description ?? '',
        category: row.category,
        date: row.date ?? null,
        annual: row.annual === true,
        reminder_enabled: row.reminder_enabled === true,
        reminder_time: row.reminder_time ?? null,
        reminder_days: [...(row.reminder_days ?? [])]
            .sort((a, b) => a - b),
        status: row.status ?? 'pending'
    };
}

function sameValues(a, b) {
    return Boolean(a && b) &&
        JSON.stringify(editableFields(a)) ===
        JSON.stringify(editableFields(b));
}

async function getOperations(accountId, coupleId) {
    const rows = await db.sharedOperations
        .where('[accountId+coupleId]')
        .equals([accountId, coupleId])
        .toArray();

    return rows.filter(row =>
        row.entityType === 'plan'
    );
}

async function requireActiveSpace(accountId, coupleId) {
    const space = await db.sharedCouples.get([
        accountId,
        coupleId
    ]);

    if (space?.status !== 'active') {
        throw new Error(
            'Esta vinculación es de solo lectura.'
        );
    }

    return space;
}

export async function queueSharedPlanChange({
    accountId,
    coupleId,
    kind,
    row = null,
    operation,
    values,
    completed
}) {
    await verifySession(accountId);

    if (
        !coupleId ||
        !['wish', 'special_date'].includes(kind) ||
        !['create', 'update', 'delete'].includes(operation)
    ) {
        throw new Error('Operación inválida.');
    }

    const entityId = operation === 'create'
        ? crypto.randomUUID()
        : row?.id;

    if (!entityId) {
        throw new Error('Registro inválido.');
    }

    const id = operationId(
        accountId, coupleId, kind, entityId
    );

    return db.transaction(
        'rw',
        db.sharedOperations,
        db.sharedPlans,
        db.sharedCouples,
        async () => {
            assertAccount(accountId);

            await requireActiveSpace(accountId, coupleId);

            const existing = await db.sharedOperations.get(id);

            if (
                existing?.attemptedAt ||
                existing?.status === 'conflict'
            ) {
                throw new Error(
                    'Primero resuelve el cambio pendiente.'
                );
            }

            if (
                existing &&
                row?._localRevision !== existing.revision
            ) {
                throw new Error(
                    'El cambio local fue modificado. Actualiza primero.'
                );
            }

            const cached = await db.sharedPlans.get(
                localId(
                    accountId, coupleId, kind, entityId
                )
            );

            const snapshot = cached?.snapshot;

            if (operation !== 'create' && !existing) {
                if (
                    !snapshot ||
                    snapshot.author_id !== accountId ||
                    snapshot.updated_at !== row.updated_at
                ) {
                    throw new Error(
                        'Actualiza el registro antes de modificarlo.'
                    );
                }
            }

            if (
                existing?.operation === 'create' &&
                operation === 'delete'
            ) {
                await db.sharedOperations.delete(id);
                assertAccount(accountId);

                return {
                    entityId,
                    cancelled: true
                };
            }

            let payload = null;

            if (operation !== 'delete') {
                const source =
                    existing?.payload ?? snapshot;

                payload = {
                    ...(source ? editableFields(source) : {}),

                    ...(values
                        ? cleanSharedPlanValues(kind, values)
                        : {}),

                    status: source?.status ?? 'pending'
                };

                if (typeof completed === 'boolean') {
                    if (kind !== 'wish') {
                        throw new Error('No es un deseo.');
                    }

                    payload.status = completed
                        ? 'completed'
                        : 'pending';
                }

                if (!payload.title) {
                    throw new Error('El título es obligatorio.');
                }
            }

            const now = new Date().toISOString();

            const finalOperation =
                existing?.operation === 'create'
                    ? 'create'
                    : operation;

            await db.sharedOperations.put({
                id,
                accountId,
                coupleId,
                entityType: 'plan',
                entityId,
                kind,

                operation: finalOperation,

                title:
                    payload?.title ??
                    existing?.title ??
                    snapshot?.title,

                payload,

                baseUpdatedAt:
                    existing?.baseUpdatedAt ??
                    snapshot?.updated_at ??
                    null,

                revision: crypto.randomUUID(),
                status: 'pending',

                createdAt: existing?.createdAt ?? now,
                updatedAt: now,

                attemptedAt: null
            });

            assertAccount(accountId);

            return { entityId };
        }
    );
}

export async function getLocalSharedPlanState(
    { accountId, coupleId, kind },
    remotePlans = null
) {
    await verifySession(accountId);

    const result = await db.transaction(
        'r',
        db.sharedPlans,
        db.sharedOperations,
        db.sharedCouples,
        async () => {
            const space = await db.sharedCouples.get([
                accountId, coupleId
            ]);

            const cached = await db.sharedPlans
                .where('[accountId+coupleId+kind]')
                .equals([accountId, coupleId, kind])
                .toArray();

            const operations = space?.status === 'active'
                ? (await getOperations(accountId, coupleId))
                    .filter(op => op.kind === kind)
                : [];

            const base = (
                space?.status === 'active' &&
                Array.isArray(remotePlans)
            )
                ? remotePlans
                : cached.map(row => row.snapshot);

            const items = new Map(
                base
                    .filter(row =>
                        row &&
                        row.couple_id === coupleId &&
                        row.kind === kind &&
                        !row.deleted_at
                    )
                    .map(row => [row.id, row])
            );

            for (const op of operations) {
                if (op.status === 'conflict') continue;

                const previous = items.get(op.entityId);

                if (
                    op.operation === 'delete' &&
                    !previous
                ) continue;

                items.set(op.entityId, {
                    ...previous,
                    ...op.payload,

                    id: op.entityId,
                    couple_id: coupleId,
                    author_id: accountId,
                    kind,

                    created_at:
                        previous?.created_at ?? op.createdAt,

                    updated_at:
                        previous?.updated_at ?? op.updatedAt,

                    deleted_at: null,

                    _localRevision: op.revision,
                    _pendingOperation: op.operation
                });
            }

            return {
                items: [...items.values()],
                operations,

                editable: space?.status === 'active',

                cachedAt:
                    space?.planSnapshotAt?.[kind] ?? null
            };
        }
    );

    assertAccount(accountId);

    return result;
}


export async function undoSharedPlanChange({
    accountId,
    coupleId,
    kind,
    planId
}) {
    await verifySession(accountId);

    return db.transaction(
        'rw',
        db.sharedOperations,
        db.sharedCouples,
        async () => {
            assertAccount(accountId);

            await requireActiveSpace(accountId, coupleId);

            const id = operationId(
                accountId, coupleId, kind, planId
            );

            const op = await db.sharedOperations.get(id);

            if (!op) {
                throw new Error('El cambio ya no está pendiente.');
            }

            if (
                op.attemptedAt ||
                op.status === 'conflict'
            ) {
                throw new Error(
                    'El cambio requiere confirmación o revisión.'
                );
            }

            await db.sharedOperations.delete(id);
            assertAccount(accountId);

            return {
                entityId: planId,
                cancelled: true
            };
        }
    );
}


export async function resolveSharedPlanConflict({
    accountId,
    coupleId,
    kind,
    planId,
    decision
}) {
    await verifySession(accountId);

    if (!['server', 'copy'].includes(decision)) {
        throw new Error('Decisión inválida.');
    }

    return db.transaction(
        'rw',
        db.sharedOperations,
        db.sharedCouples,
        async () => {
            assertAccount(accountId);

            await requireActiveSpace(accountId, coupleId);

            const id = operationId(
                accountId, coupleId, kind, planId
            );

            const op = await db.sharedOperations.get(id);

            if (op?.status !== 'conflict') {
                throw new Error('El conflicto ya no está disponible.');
            }

            if (decision === 'server') {
                await db.sharedOperations.delete(id);
                assertAccount(accountId);

                return {
                    entityId: planId,
                    cancelled: true
                };
            }

            if (!op.payload) {
                throw new Error(
                    'No hay contenido local para copiar.'
                );
            }

            const entityId = crypto.randomUUID();
            const now = new Date().toISOString();

            await db.sharedOperations.put({
                ...op,

                id: operationId(
                    accountId, coupleId, kind, entityId
                ),

                entityId,

                operation: 'create',
                baseUpdatedAt: null,
                revision: crypto.randomUUID(),
                status: 'pending',
                attemptedAt: null,
                createdAt: now,
                updatedAt: now
            });

            await db.sharedOperations.delete(id);

            assertAccount(accountId);

            return { entityId };
        }
    );
}

async function readRemote(op) {
    const { data, error } = await supabase
        .from('shared_plans')
        .select('*')
        .eq('id', op.entityId)
        .eq('author_id', op.accountId)
        .eq('couple_id', op.coupleId)
        .eq('kind', op.kind)
        .maybeSingle();

    if (error) throw error;

    return data;
}

function alreadyApplied(op, remote) {
    if (!remote) return false;

    return op.operation === 'delete'
        ? Boolean(remote.deleted_at)
        : !remote.deleted_at && sameValues(remote, op.payload);
}

async function applyOperation(op) {
    await verifySession(op.accountId);

    const remote = await readRemote(op);

    if (alreadyApplied(op, remote)) {
        return { plan: remote };
    }

    if (op.operation === 'create') {
        if (remote) return { conflict: true };

        const { data, error } = await supabase
            .from('shared_plans')
            .insert({
                ...op.payload,

                id: op.entityId,
                couple_id: op.coupleId,
                author_id: op.accountId,
                kind: op.kind
            })
            .select('*')
            .single();

        if (error?.code === '23505') {
            const latest = await readRemote(op);

            return alreadyApplied(op, latest)
                ? { plan: latest }
                : { conflict: true };
        }

        if (error) throw error;

        return { plan: data };
    }

    if (
        !remote ||
        remote.deleted_at ||
        remote.updated_at !== op.baseUpdatedAt
    ) {
        return { conflict: true };
    }

    const changes = op.operation === 'delete'
        ? { deleted_at: new Date().toISOString() }
        : op.payload;

    const { data, error } = await supabase
        .from('shared_plans')
        .update(changes)
        .eq('id', op.entityId)
        .eq('author_id', op.accountId)
        .eq('couple_id', op.coupleId)
        .eq('kind', op.kind)
        .eq('updated_at', op.baseUpdatedAt)
        .is('deleted_at', null)
        .select('*')
        .maybeSingle();

    if (error) throw error;

    if (!data) {
        const latest = await readRemote(op);

        return alreadyApplied(op, latest)
            ? { plan: latest }
            : { conflict: true };
    }

    return { plan: data };
}

async function runSynchronization({
    accountId,
    coupleId
}) {
    await verifySession(accountId);

    const operations = (
        await getOperations(accountId, coupleId)
    ).filter(op => op.status === 'pending');

    if (!operations.length) {
        return { synced: 0 };
    }

    const status = await getCoupleStatus();

    if (
        !status?.linked ||
        status.couple_id !== coupleId
    ) {
        throw new Error('La vinculación ha cambiado.');
    }

    await verifySession(accountId);

    let synced = 0;

    for (const item of operations) {
        await verifySession(accountId);

        const op = await db.transaction(
            'rw',
            db.sharedOperations,
            db.sharedCouples,
            async () => {
                assertAccount(accountId);

                await requireActiveSpace(accountId, coupleId);

                const current =
                    await db.sharedOperations.get(item.id);

                if (current?.status !== 'pending') {
                    return null;
                }

                current.attemptedAt ??=
                    new Date().toISOString();

                await db.sharedOperations.put(current);

                return current;
            }
        );

        if (!op) continue;

        try {
            const result = await applyOperation(op);

            await verifySession(accountId);

            await db.transaction(
                'rw',
                db.sharedOperations,
                db.sharedPlans,
                db.sharedCouples,
                async () => {
                    assertAccount(accountId);

                    const space = await db.sharedCouples.get([
                        accountId,
                        coupleId
                    ]);

                    const current =
                        await db.sharedOperations.get(op.id);

                    if (
                        space?.status !== 'active' ||
                        current?.revision !== op.revision ||
                        current?.status !== 'pending'
                    ) return;

                    if (result.conflict) {
                        await db.sharedOperations.update(
                            op.id,
                            { status: 'conflict' }
                        );

                        return;
                    }

                    const plan = result.plan;

                    const id = localId(
                        accountId,
                        coupleId,
                        op.kind,
                        plan.id
                    );

                    if (plan.deleted_at) {
                        await db.sharedPlans.delete(id);
                    } else {
                        const previous =
                            await db.sharedPlans.get(id);

                        if (
                            !previous ||
                            String(previous.updatedAt) <=
                            String(plan.updated_at)
                        ) {
                            await db.sharedPlans.put({
                                id,
                                accountId,
                                coupleId,
                                kind: op.kind,
                                updatedAt: plan.updated_at,
                                snapshot: plan
                            });
                        }
                    }

                    await db.sharedCouples.update(
                        [accountId, coupleId],
                        {
                            planSnapshotRequestAt: {
                                ...space.planSnapshotRequestAt,

                                [op.kind]: Math.max(
                                    Date.now(),
                                    space.planSnapshotRequestAt?.[op.kind] ?? 0
                                )
                            }
                        }
                    );

                    await db.sharedOperations.delete(op.id);
                    assertAccount(accountId);

                    synced++;
                }
            );

        } catch (error) {
            if ([
                '23514', '22007', '22P02', '42501', 'P0001'
            ].includes(error.code)) {

                await verifySession(accountId);

                await db.transaction(
                    'rw',
                    db.sharedOperations,
                    async () => {
                        const current =
                            await db.sharedOperations.get(op.id);

                        if (
                            current?.revision === op.revision &&
                            current?.status === 'pending'
                        ) {
                            await db.sharedOperations.update(
                                op.id,
                                { status: 'conflict' }
                            );
                        }
                    }
                );

                continue;
            }

            // El cambio queda guardado para otro intento.
            break;
        }
    }

    return { synced };
}

export async function syncSharedPlanOperations(context) {
    const key = JSON.stringify([
        context.accountId,
        context.coupleId
    ]);

    if (syncLocks.has(key)) {
        return syncLocks.get(key);
    }

    const execute = () => runSynchronization(context);

    const task = Promise.resolve()
        .then(() =>
            typeof navigator.locks?.request === 'function'
                ? navigator.locks.request(
                    `thetime-plans:${key}`,
                    execute
                )
                : execute()
        )
        .finally(() => syncLocks.delete(key));

    syncLocks.set(key, task);

    return task;
}
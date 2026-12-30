import { db } from './database';

import {
    getAccountSession,
    getLastKnownAccountId
} from './authService';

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

export async function saveSharedPlanSnapshot({
    accountId,
    coupleId,
    kind,
    plans,
    requestStartedAt = Date.now()
}) {
    await verifySession(accountId);

    if (
        !coupleId ||
        !['wish', 'special_date'].includes(kind) ||
        !Array.isArray(plans) ||
        plans.some(plan =>
            !plan.id ||
            plan.couple_id !== coupleId ||
            plan.kind !== kind ||
            plan.deleted_at
        )
    ) {
        throw new Error('Datos compartidos inválidos.');
    }

    return db.transaction(
        'rw',
        db.sharedPlans,
        db.sharedCouples,
        async () => {
            assertAccount(accountId);

            const space = await db.sharedCouples.get([
                accountId,
                coupleId
            ]);

            if (space?.status !== 'active') {
                return false;
            }

            if (
                (space.planSnapshotRequestAt?.[kind] ?? 0)
                >= requestStartedAt
            ) {
                return false;
            }

            const rows = plans.map(plan => ({
                id: JSON.stringify([
                    accountId,
                    coupleId,
                    kind,
                    plan.id
                ]),

                accountId,
                coupleId,
                kind,
                updatedAt: plan.updated_at,
                snapshot: plan
            }));

            const existing = await db.sharedPlans
                .where('[accountId+coupleId+kind]')
                .equals([accountId, coupleId, kind])
                .toArray();

            const currentIds = new Set(
                rows.map(row => row.id)
            );

            const removed = existing
                .filter(row => !currentIds.has(row.id))
                .map(row => row.id);

            const previousRows = new Map(
                existing.map(row => [row.id, row])
            );

            const changed = rows.filter(row =>
                JSON.stringify(previousRows.get(row.id)?.snapshot)
                !== JSON.stringify(row.snapshot)
            );

            if (removed.length) {
                await db.sharedPlans.bulkDelete(removed);
            }

            if (changed.length) {
                await db.sharedPlans.bulkPut(changed);
            }

            await db.sharedCouples.update(
                [accountId, coupleId],
                {
                    planSnapshotAt: {
                        ...space.planSnapshotAt,
                        [kind]: new Date().toISOString()
                    },

                    planSnapshotRequestAt: {
                        ...space.planSnapshotRequestAt,
                        [kind]: requestStartedAt
                    }
                }
            );

            assertAccount(accountId);

            return true;
        }
    );
}

export async function getCachedSharedPlans({
    accountId,
    coupleId,
    kind
}) {
    await verifySession(accountId);

    const result = await db.transaction(
        'r',
        db.sharedPlans,
        db.sharedCouples,
        async () => {
            const space = await db.sharedCouples.get([
                accountId,
                coupleId
            ]);

            const rows = await db.sharedPlans
                .where('[accountId+coupleId+kind]')
                .equals([accountId, coupleId, kind])
                .toArray();

            return {
                cachedAt:
                    space?.planSnapshotAt?.[kind] ?? null,

                plans: rows
                    .map(row => row.snapshot)
                    .filter(Boolean)
            };
        }
    );

    assertAccount(accountId);

    return result;
}
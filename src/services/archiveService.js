import { db } from './database';
import { estimateValueBytes } from './storageService';
import {
    cancelEventNotifications
} from './notificationService';

import {
    cancelScheduleNotifications
} from './scheduleNotificationService';

function getCutoffDate(months) {
    const value = Number(months);

    if (![3, 6, 12].includes(value)) {
        throw new Error('Periodo no válido.');
    }

    const date = new Date();
    const day = date.getDate();

    date.setDate(1);
    date.setMonth(date.getMonth() - value);

    const lastDay = new Date(
        date.getFullYear(),
        date.getMonth() + 1,
        0
    ).getDate();

    date.setDate(Math.min(day, lastDay));

    return date;
}

function toLocalDate(date) {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')
    ].join('-');
}

export async function getArchiveCandidates(months = 6) {
    const cutoff = getCutoffDate(months);
    const cutoffDate = toLocalDate(cutoff);

    return await db.transaction(
        'r',
        db.events,
        db.cycles,
        db.academicTasks,
        async () => {
            const events = await db.events
                .filter(event => {
                    if (event.archivedAt) return false;
                    if (event.status !== 'completed') return false;

                    if (event.source === 'academicTask') {
                        return false;
                    }

                    if (event.academicTaskId || event.seriesId) {
                        return false;
                    }

                    if (!event.date || event.date >= cutoffDate) {
                        return false;
                    }

                    if (!event.completedAt) return false;

                    const completedAt = new Date(
                        event.completedAt
                    ).getTime();

                    return Number.isFinite(completedAt) &&
                        completedAt < cutoff.getTime();
                })
                .toArray();

            const cycles = await db.cycles
                .filter(cycle =>
                    !cycle.archivedAt &&
                    cycle.active === false &&
                    cycle.endDate &&
                    cycle.endDate < cutoffDate
                )
                .toArray();

            const eligibleCycles = [];

            for (const cycle of cycles) {
                const tasks = await db.academicTasks
                    .where('cycleId')
                    .equals(cycle.id)
                    .toArray();

                if (
                    tasks.some(task => task.status !== 'completed')
                ) {
                    continue;
                }

                const linkedEvents = [];
                let validCycle = true;

                for (const task of tasks) {
                    if (!task.eventId) {
                        validCycle = false;
                        break;
                    }

                    const event = await db.events.get(
                        Number(task.eventId)
                    );

                    if (
                        !event ||
                        event.source !== 'academicTask' ||
                        Number(event.academicTaskId) !== Number(task.id) ||
                        event.status !== 'completed' ||
                        event.archivedAt ||
                        event.seriesId
                    ) {
                        validCycle = false;
                        break;
                    }

                    linkedEvents.push(event);
                }

                if (validCycle) {
                    eligibleCycles.push({
                        ...cycle,
                        linkedEvents
                    });
                }
            }

            return {
                events,
                cycles: eligibleCycles
            };
        }
    );
}

export async function getArchivePreview(months = 6) {
    const { events, cycles } =
        await getArchiveCandidates(months);

    const eventBytes = events.reduce(
        (total, event) =>
            total + estimateValueBytes(event),
        0
    );

    const linkedEventCount = cycles.reduce(
        (total, cycle) => total + cycle.linkedEvents.length,
        0
    );

    const cycleBytes = cycles.reduce(
        (total, cycle) => {
            const { linkedEvents, ...cycleData } = cycle;

            return total +
                estimateValueBytes(cycleData) +
                linkedEvents.reduce(
                    (sum, event) =>
                        sum + estimateValueBytes(event),
                    0
                );
        },
        0
    );

    return {
        eventCount: events.length,
        cycleCount: cycles.length,
        linkedEventCount,

        totalCount:
            events.length +
            cycles.length +
            linkedEventCount,

        eventBytes,
        cycleBytes,
        totalBytes: eventBytes + cycleBytes,

        eventIds: events.map(event => event.id),
        cycleIds: cycles.map(cycle => cycle.id),

        linkedEventIds: cycles.flatMap(cycle =>
            cycle.linkedEvents.map(event => event.id)
        )
    };
}

function sameIds(first = [], second = []) {
    if (!Array.isArray(first) || !Array.isArray(second)) {
        return false;
    }

    const a = [...first].map(Number).sort((x, y) => x - y);
    const b = [...second].map(Number).sort((x, y) => x - y);

    return a.length === b.length &&
        a.every((id, index) => id === b[index]);
}

export async function archiveOldData(months, expectedPreview) {
    if (!expectedPreview) {
        throw new Error(
            'Debes revisar la vista previa antes de archivar.'
        );
    }

    const result = await db.transaction(
        'rw',
        db.events,
        db.cycles,
        db.academicTasks,
        db.schedules,
        async () => {
            const { events, cycles } =
                await getArchiveCandidates(months);

            const eventIds = events.map(event => event.id);

            const cycleIds = cycles.map(cycle => cycle.id);

            const linkedEventIds = cycles.flatMap(cycle =>
                cycle.linkedEvents.map(event => event.id)
            );

            if (
                !sameIds(eventIds, expectedPreview.eventIds) ||
                !sameIds(cycleIds, expectedPreview.cycleIds) ||
                !sameIds(
                    linkedEventIds,
                    expectedPreview.linkedEventIds
                )
            ) {
                throw new Error(
                    'Los registros han cambiado. Actualiza la vista previa antes de continuar.'
                );
            }

            const scheduleIds = [];

            for (const cycle of cycles) {
                const schedules = await db.schedules
                    .where('cycleId')
                    .equals(cycle.id)
                    .toArray();

                for (const schedule of schedules) {
                    scheduleIds.push(schedule.id);

                    await db.schedules.update(schedule.id, {
                        reminderStatus: 'inactive',
                        reminderCount: 0,
                        reminderError: ''
                    });
                }
            }

            const archivedAt = new Date().toISOString();

            for (const event of events) {
                await db.events.update(event.id, {
                    archivedAt,
                    archiveReason: 'oldActivity'
                });
            }

            for (const cycle of cycles) {
                await db.cycles.update(cycle.id, {
                    archivedAt,
                    active: false
                });

                for (const event of cycle.linkedEvents) {
                    await db.events.update(event.id, {
                        archivedAt,
                        archiveReason: 'academicCycle',
                        archivedCycleId: cycle.id
                    });
                }
            }

            return {
                eventCount: eventIds.length,
                cycleCount: cycleIds.length,
                linkedEventCount: linkedEventIds.length,
                totalCount:
                    eventIds.length +
                    cycleIds.length +
                    linkedEventIds.length,
                eventIds,
                cycleIds,
                linkedEventIds,
                scheduleIds,
                archivedAt
            };
        }
    );

    const cancellationResults = await Promise.allSettled([
        ...[
            ...result.eventIds,
            ...result.linkedEventIds
        ].map(id => cancelEventNotifications(id)),

        ...result.scheduleIds.map(id =>
            cancelScheduleNotifications(id)
        )
    ]);

    return {
        ...result,
        notificationErrors: cancellationResults.filter(
            item => item.status === 'rejected'
        ).length
    };
}

export async function getArchivedData() {
    return await db.transaction(
        'r',
        db.events,
        db.cycles,
        async () => {
            const events = await db.events
                .filter(event =>
                    Boolean(event.archivedAt) &&
                    event.archiveReason === 'oldActivity'
                )
                .toArray();

            const cycles = await db.cycles
                .filter(cycle =>
                    Boolean(cycle.archivedAt)
                )
                .toArray();

            const linkedEvents = await db.events
                .filter(event =>
                    Boolean(event.archivedAt) &&
                    event.archiveReason === 'academicCycle'
                )
                .toArray();

            return {
                events: events.sort((a, b) =>
                    b.archivedAt.localeCompare(a.archivedAt)
                ),

                cycles: cycles.map(cycle => ({
                    ...cycle,
                    linkedEventCount: linkedEvents.filter(
                        event =>
                            Number(event.archivedCycleId) ===
                            Number(cycle.id)
                    ).length
                })).sort((a, b) =>
                    b.archivedAt.localeCompare(a.archivedAt)
                )
            };
        }
    );
}

export async function restoreArchivedEvent(id) {
    const eventId = Number(id);

    return await db.transaction(
        'rw',
        db.events,
        async () => {
            const event = await db.events.get(eventId);

            if (!event || !event.archivedAt) {
                throw new Error(
                    'No se encontró la actividad archivada.'
                );
            }

            if (
                event.archiveReason !== 'oldActivity' ||
                event.source === 'academicTask'
            ) {
                throw new Error(
                    'Esta actividad debe restaurarse desde su ciclo académico.'
                );
            }

            await db.events.update(eventId, {
                archivedAt: null,
                archiveReason: null,
                archivedCycleId: null
            });

            return true;
        }
    );
}

export async function restoreArchivedCycle(id) {
    const cycleId = Number(id);

    return await db.transaction(
        'rw',
        db.cycles,
        db.events,
        async () => {
            const cycle = await db.cycles.get(cycleId);

            if (!cycle || !cycle.archivedAt) {
                throw new Error(
                    'No se encontró el ciclo archivado.'
                );
            }

            const linkedEvents = await db.events
                .filter(event =>
                    Boolean(event.archivedAt) &&
                    event.archiveReason === 'academicCycle' &&
                    Number(event.archivedCycleId) === cycleId
                )
                .toArray();

            for (const event of linkedEvents) {
                await db.events.update(event.id, {
                    archivedAt: null,
                    archiveReason: null,
                    archivedCycleId: null
                });
            }

            await db.cycles.update(cycleId, {
                archivedAt: null,
                active: false
            });

            return {
                restoredCycle: true,
                restoredEvents: linkedEvents.length
            };
        }
    );
}
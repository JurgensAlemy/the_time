
import { db } from './database';

import {
    scheduleEventNotifications,
    cancelEventNotifications
} from './notificationService';

import {
    updateAcademicTask,
    deleteAcademicTask
} from './academicTaskService';

import {
    createRecurringEvent,
    getSeriesOccurrences,
    deleteRecurringOccurrence,
    updateRecurringOccurrence,
    updateRecurringSeries
} from './recurrenceService';

export async function createEvent(event) {

    if (
        event.recurrence &&
        event.recurrence.frequency !== 'none'
    ) {
        const seriesId = await createRecurringEvent(event);
        const occurrences = await getSeriesOccurrences(seriesId);

        return occurrences[0]?.id;
    }

    const now = new Date().toISOString();

    const id = await db.events.add({
        ...event,
        status: 'pending',
        createdAt: now,
        updatedAt: now
    });

    const savedEvent = await db.events.get(id);

    try {
        await scheduleEventNotifications(savedEvent);
    } catch (error) {
        console.error(
            'Error al programar recordatorios:',
            error
        );
    }

    return id;
}

export async function getEvents() {
    return await db.events.toArray();
}

export async function getEventById(id) {
    return await db.events.get(Number(id));
}

export async function updateEvent(id, changes, scope = 'single') {
    const eventId = Number(id);
    const current = await db.events.get(eventId);

    if (!current) {
        throw new Error('No se encontró la actividad.');
    }

    if (current.archivedAt) {
        throw new Error(
            'Debes restaurar esta actividad antes de modificarla.'
        );
    }

    // Sincronizar actividades académicas.
    if (
        current.source === 'academicTask' &&
        current.academicTaskId
    ) {
        const taskChanges = {};

        const fieldMap = {
            title: 'title',
            description: 'description',
            date: 'dueDate',
            time: 'dueTime',
            location: 'location',
            priority: 'priority',
            reminders: 'reminders',
            status: 'status',
            completedAt: 'completedAt'
        };

        for (const [eventField, taskField] of
            Object.entries(fieldMap)) {

            if (
                Object.prototype.hasOwnProperty.call(
                    changes,
                    eventField
                )
            ) {
                taskChanges[taskField] =
                    changes[eventField];
            }
        }

        await updateAcademicTask(
            current.academicTaskId,
            taskChanges
        );

        return 1;
    }

    if (
        current.seriesId &&
        !Object.prototype.hasOwnProperty.call(changes, 'status')
    ) {
        if (scope === 'single') {
            return await updateRecurringOccurrence(
                eventId,
                changes
            );
        }

        return await updateRecurringSeries(
            eventId,
            changes,
            scope
        );
    }

    // Actualizar actividades personales de forma segura.
    const result = await db.transaction(
        'rw',
        db.events,
        async () => {
            const latest = await db.events.get(eventId);

            if (!latest) {
                throw new Error(
                    'No se encontró la actividad.'
                );
            }

            if (latest.archivedAt) {
                throw new Error(
                    'Debes restaurar esta actividad antes de modificarla.'
                );
            }

            return await db.events.update(eventId, {
                ...changes,
                updatedAt: new Date().toISOString()
            });
        }
    );

    const updatedEvent = await db.events.get(eventId);

    if (updatedEvent) {
        try {
            await scheduleEventNotifications(updatedEvent);
        } catch (error) {
            console.error(
                'Error al actualizar recordatorios:',
                error
            );
        }
    }

    return result;
}

export async function deleteEvent(id, scope = 'single') {
    const eventId = Number(id);
    const event = await db.events.get(eventId);

    if (!event) return;

    if (event.archivedAt) {
        throw new Error(
            'Debes restaurar esta actividad antes de eliminarla.'
        );
    }

    if (event.seriesId) {
        return await deleteRecurringOccurrence(
            eventId,
            scope
        );
    }

    // Eliminar también la actividad académica vinculada.
    if (
        event.source === 'academicTask' &&
        event.academicTaskId
    ) {
        await deleteAcademicTask(event.academicTaskId);
        return;
    }

    // Eliminar actividades personales de forma segura.
    const deleted = await db.transaction(
        'rw',
        db.events,
        db.reminders,
        async () => {
            const latest = await db.events.get(eventId);

            if (!latest) return false;

            if (latest.archivedAt) {
                throw new Error(
                    'Debes restaurar esta actividad antes de eliminarla.'
                );
            }

            await db.reminders
                .where('eventId')
                .equals(eventId)
                .delete();

            await db.events.delete(eventId);

            return true;
        }
    );

    if (deleted) {
        try {
            await cancelEventNotifications(eventId);
        } catch (error) {
            console.error(
                'Actividad eliminada, pero no se pudieron cancelar sus recordatorios:',
                error
            );
        }
    }
}

export async function completeEvent(id) {
    return await updateEvent(id, {
        status: 'completed',
        completedAt: new Date().toISOString()
    });
}

export async function reopenEvent(id) {
    return await updateEvent(id, {
        status: 'pending',
        completedAt: null
    });
}

export async function deleteMultipleEvents(ids) {
    const uniqueIds = [...new Set(ids.map(Number))]
        .filter(id => Number.isSafeInteger(id) && id > 0);

    const result = {
        deleted: [],
        failed: []
    };

    for (const id of uniqueIds) {
        try {
            await deleteEvent(id, 'single');
            result.deleted.push(id);
        } catch (error) {
            console.error(
                `Error al eliminar actividad ${id}:`,
                error
            );

            result.failed.push(id);
        }
    }

    return result;
}
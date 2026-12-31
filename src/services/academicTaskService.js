import { uiT } from './i18n';

import { db } from './database';
import {
    scheduleEventNotifications,
    cancelEventNotifications
} from './notificationService';

export const academicTaskTypes = [
    { id: 'task', label: uiT('Tarea'), color: '#60a5fa' },
    { id: 'assignment', label: uiT('Trabajo'), color: '#a78bfa' },
    { id: 'project', label: uiT('Proyecto'), color: '#34d399' },
    { id: 'exam', label: uiT('Examen'), color: '#fb7185' }
];

export async function getAcademicTasks() {
    return await db.academicTasks.toArray();
}

export async function getAcademicTasksByCycle(cycleId) {
    const tasks = await db.academicTasks
        .where('cycleId')
        .equals(Number(cycleId))
        .toArray();

    return tasks.sort((a, b) =>
        `${a.dueDate}T${a.dueTime || '23:59'}`
            .localeCompare(
                `${b.dueDate}T${b.dueTime || '23:59'}`
            )
    );
}

export async function getAcademicTasksByCourse(courseId) {
    return await db.academicTasks
        .where('courseId')
        .equals(Number(courseId))
        .toArray();
}

export async function getAcademicTaskById(id) {
    return await db.academicTasks.get(Number(id));
}

export async function validateAcademicTask(data) {
    const title = String(data.title || '').trim();
    const cycleId = Number(data.cycleId);
    const courseId = Number(data.courseId);

    if (!title) {
        throw new Error('Escribe el título de la actividad.');
    }

    if (!data.dueDate) {
        throw new Error('Selecciona una fecha de entrega.');
    }

    if (!academicTaskTypes.some(type => type.id === data.type)) {
        throw new Error('Selecciona un tipo de actividad válido.');
    }

    const cycle = await db.cycles.get(cycleId);
    const course = await db.courses.get(courseId);

    if (!cycle) {
        throw new Error('El ciclo académico no existe.');
    }

    if (cycle.archivedAt) {
        throw new Error(
            'Debes restaurar el ciclo académico antes de modificar sus actividades.'
        );
    }

    if (!course || course.cycleId !== cycleId) {
        throw new Error('Selecciona un curso válido del ciclo.');
    }

    return {
        ...data,
        title,
        cycleId,
        courseId,
        description: String(data.description || '').trim()
    };
}


function buildAcademicEvent(task, course) {
    return {
        title: task.title,
        description: task.description || '',
        category: 'university',
        date: task.dueDate,
        time: task.dueTime || '',
        endTime: '',
        allDay: !task.dueTime,
        location: task.location || '',
        priority: task.priority || 'normal',
        reminders: task.reminders || [],
        status: task.status || 'pending',
        source: 'academicTask',
        academicTaskId: task.id,
        courseId: task.courseId,
        courseName: course.name,
        academicType: task.type,
        completedAt: task.completedAt || null,
        updatedAt: new Date().toISOString()
    };
}

async function syncAcademicNotification(eventId) {
    try {
        const event = await db.events.get(eventId);

        if (event) {
            await scheduleEventNotifications(event);
        }
    } catch (error) {
        console.error(
            'Error al sincronizar recordatorio académico:',
            error
        );
    }
}

export async function createAcademicTask(data) {
    const now = new Date().toISOString();

    const result = await db.transaction(
        'rw',
        db.academicTasks,
        db.events,
        db.courses,
        db.cycles,
        async () => {
            const validated = await validateAcademicTask(data);

            const task = {
                ...validated,
                status: 'pending',
                createdAt: now,
                updatedAt: now
            };

            const taskId = await db.academicTasks.add(task);

            const course = await db.courses.get(task.courseId);

            const eventId = await db.events.add({
                ...buildAcademicEvent(
                    { ...task, id: taskId },
                    course
                ),
                createdAt: now
            });

            await db.academicTasks.update(taskId, {
                eventId
            });

            return { taskId, eventId };
        }
    );

    await syncAcademicNotification(result.eventId);

    return result.taskId;
}

export async function updateAcademicTask(id, changes) {
    const taskId = Number(id);

    const eventId = await db.transaction(
        'rw',
        db.academicTasks,
        db.events,
        db.courses,
        db.cycles,
        async () => {
            const current = await db.academicTasks.get(taskId);

            if (!current) {
                throw new Error('Actividad académica no encontrada.');
            }

            const task = await validateAcademicTask({
                ...current,
                ...changes,
                id: taskId,
                eventId: current.eventId,
                cycleId: current.cycleId,
                updatedAt: new Date().toISOString()
            });

            const course = await db.courses.get(task.courseId);

            const eventData = buildAcademicEvent(task, course);

            let linkedId = current.eventId;

            const existingEvent = linkedId
                ? await db.events.get(linkedId)
                : null;

            if (existingEvent) {
                await db.events.update(linkedId, eventData);
            } else {
                linkedId = await db.events.add({
                    ...eventData,
                    createdAt: new Date().toISOString()
                });
            }

            await db.academicTasks.update(taskId, {
                ...task,
                eventId: linkedId
            });

            return linkedId;
        }
    );

    await syncAcademicNotification(eventId);

    return true;
}

export async function completeAcademicTask(id) {
    return await updateAcademicTask(id, {
        status: 'completed',
        completedAt: new Date().toISOString()
    });
}

export async function reopenAcademicTask(id) {
    return await updateAcademicTask(id, {
        status: 'pending',
        completedAt: null
    });
}

export async function deleteAcademicTask(id) {
    const taskId = Number(id);

    const eventId = await db.transaction(
        'rw',
        db.academicTasks,
        db.events,
        db.reminders,
        db.cycles,
        async () => {
            const task = await db.academicTasks.get(taskId);

            if (!task) {
                throw new Error('Actividad académica no encontrada.');
            }

            const cycle = await db.cycles.get(
                Number(task.cycleId)
            );

            if (!cycle) {
                throw new Error(
                    'No se encontró el ciclo académico vinculado.'
                );
            }

            if (cycle.archivedAt) {
                throw new Error(
                    'Debes restaurar el ciclo académico antes de eliminar sus actividades.'
                );
            }

            if (task.eventId) {
                await db.reminders
                    .where('eventId')
                    .equals(task.eventId)
                    .delete();

                await db.events.delete(task.eventId);
            }

            await db.academicTasks.delete(taskId);

            return task.eventId;
        }
    );

    if (eventId) {
        await cancelEventNotifications(eventId);
    }

    return true;
}

export async function syncAllAcademicTaskNotifications() {
    const tasks = await db.academicTasks.toArray();

    const results = [];

    for (const task of tasks) {
        try {
            if (!task.eventId) continue;

            const event = await db.events.get(task.eventId);

            if (
                !event ||
                event.source !== 'academicTask' ||
                Number(event.academicTaskId) !== Number(task.id)
            ) {
                continue;
            }

            await scheduleEventNotifications(event);

            results.push({
                id: task.id,
                status: 'success'
            });

        } catch (error) {
            results.push({
                id: task.id,
                status: 'error',
                error: error.message
            });
        }
    }

    return results;
}
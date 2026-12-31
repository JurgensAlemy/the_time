import { uiT } from './i18n';
import { db } from './database';
import {
    scheduleClassNotifications,
    cancelScheduleNotifications
} from './scheduleNotificationService';

export const weekDays = [
    { id: 1, name: uiT('Lunes'), short: uiT('Lun') },
    { id: 2, name: uiT('Martes'), short: uiT('Mar') },
    { id: 3, name: uiT('Miércoles'), short: uiT('Mié') },
    { id: 4, name: uiT('Jueves'), short: uiT('Jue') },
    { id: 5, name: uiT('Viernes'), short: uiT('Vie') },
    { id: 6, name: uiT('Sábado'), short: uiT('Sáb') },
    { id: 0, name: uiT('Domingo'), short: uiT('Dom') }
];

async function validateSchedule(data, excludeId = null) {
    const courseId = Number(data.courseId);
    const day = Number(data.day);

    const course = await db.courses.get(courseId);

    if (!course) {
        throw new Error('Selecciona un curso válido.');
    }

    const cycle = await db.cycles.get(
        Number(course.cycleId)
    );

    if (!cycle || cycle.archivedAt) {
        throw new Error(
            'Debes restaurar el ciclo antes de gestionar sus horarios.'
        );
    }

    if (!weekDays.some(item => item.id === day)) {
        throw new Error('Selecciona un día válido.');
    }

    const validTime = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
        !validTime.test(data.startTime || '') ||
        !validTime.test(data.endTime || '')
    ) {
        throw new Error('Selecciona las horas de inicio y fin.');
    }

    if (data.endTime <= data.startTime) {
        throw new Error(
            'La hora final debe ser posterior a la inicial.'
        );
    }

    const schedules = await db.schedules
        .where('cycleId')
        .equals(course.cycleId)
        .toArray();

    const conflict = schedules.find(item =>
        item.id !== excludeId &&
        Number(item.day) === day &&
        data.startTime < item.endTime &&
        data.endTime > item.startTime
    );

    if (conflict) {
        throw new Error(
            `El horario coincide con ${conflict.course} ` +
            `(${conflict.startTime} - ${conflict.endTime}).`
        );
    }

    return {
        ...data,
        courseId,
        cycleId: course.cycleId,
        course: course.name,
        day,
        room: String(data.room || '').trim(),
        modality: data.modality || 'presential',
        classType: data.classType || 'theory'
    };
}

export async function getScheduleById(id) {
    return await db.schedules.get(Number(id));
}

export async function createSchedule(data) {
    const id = await db.transaction(
        'rw',
        db.cycles,
        db.courses,
        db.schedules,
        async () => {
            const validated = await validateSchedule(data);
            const now = new Date().toISOString();

            return await db.schedules.add({
                ...validated,
                createdAt: now,
                updatedAt: now
            });
        }
    );

    await syncScheduleReminder(id);

    return id;
}

export async function updateSchedule(id, data) {
    const scheduleId = Number(id);

    const result = await db.transaction(
        'rw',
        db.cycles,
        db.courses,
        db.schedules,
        async () => {
            const previous = await db.schedules.get(scheduleId);

            if (!previous) {
                throw new Error('No se encontró el horario.');
            }

            const previousCycle = await db.cycles.get(
                Number(previous.cycleId)
            );

            if (!previousCycle || previousCycle.archivedAt) {
                throw new Error(
                    'Debes restaurar el ciclo antes de modificar este horario.'
                );
            }

            const validated = await validateSchedule(
                { ...previous, ...data },
                scheduleId
            );

            if (validated.cycleId !== previous.cycleId) {
                throw new Error(
                    'No puedes trasladar un horario a otro ciclo.'
                );
            }

            return await db.schedules.update(scheduleId, {
                ...validated,
                updatedAt: new Date().toISOString()
            });
        }
    );

    await syncScheduleReminder(scheduleId);

    return result;
}

export async function deleteSchedule(id) {
    const scheduleId = Number(id);

    const result = await db.transaction(
        'rw',
        db.cycles,
        db.schedules,
        async () => {
            const schedule = await db.schedules.get(
                scheduleId
            );

            if (!schedule) return;

            const cycle = await db.cycles.get(
                Number(schedule.cycleId)
            );

            if (!cycle || cycle.archivedAt) {
                throw new Error(
                    'Debes restaurar el ciclo antes de eliminar este horario.'
                );
            }

            await db.schedules.delete(scheduleId);

            return true;
        }
    );

    await cancelScheduleNotifications(scheduleId);

    return result;
}

export function formatScheduleTime(time) {
    if (!time) return '--:--';

    const [hours, minutes] = time.split(':').map(Number);

    const period = hours >= 12 ? 'PM' : 'AM';
    const hour = hours % 12 || 12;

    return `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
}

export async function syncScheduleReminder(id) {
    const schedule = await db.schedules.get(Number(id));

    if (!schedule) return;

    try {
        const result = await scheduleClassNotifications(
            schedule
        );

        await db.schedules.update(schedule.id, {
            reminderStatus: result.status,
            reminderCount: result.count,
            reminderError: ''
        });

    } catch (error) {
        await db.schedules.update(schedule.id, {
            reminderStatus: 'error',
            reminderCount: 0,
            reminderError: error.message
        });
    }
}
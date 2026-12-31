import { uiT, uiFmt } from './i18n';
import { db } from './database';
import { getActivityStatus } from './statisticsService';
import { format } from 'date-fns';

export async function getDailySummary(
    profile = {},
    now = new Date()
) {
    const today = format(now, 'yyyy-MM-dd');
    const hour = now.getHours();

    const allEvents = await db.events.toArray();

    const events = allEvents.filter(event =>
        !event.archivedAt &&
        (
            profile.studiesEnabled ||
            event.source !== 'academicTask'
        )
    );

    const todayEvents = events
        .filter(event => event.date === today)
        .sort((a, b) =>
            (a.time || '00:00').localeCompare(
                b.time || '00:00'
            )
        );

    const completed = todayEvents.filter(
        event => getActivityStatus(event, now) === 'completed'
    );

    const pending = todayEvents.filter(
        event => getActivityStatus(event, now) === 'pending'
    );

    const overdue = events.filter(
        event => getActivityStatus(event, now) === 'overdue'
    );

    const todayOverdue = todayEvents.filter(
        event => getActivityStatus(event, now) === 'overdue'
    );

    let classes = [];

    if (profile.studiesEnabled) {
        const cycles = await db.cycles.toArray();

        const activeCycle = cycles.find(
            cycle => !cycle.archivedAt &&
                cycle.active &&
                cycle.startDate <= today &&
                cycle.endDate >= today
        );

        if (activeCycle) {
            const schedules = await db.schedules.toArray();

            classes = schedules.filter(
                schedule =>
                    Number(schedule.cycleId) === Number(activeCycle.id) &&
                    Number(schedule.day) === now.getDay()
            ).sort((a, b) =>
                (a.startTime || '').localeCompare(
                    b.startTime || ''
                )
            );
        }
    }

    const total = todayEvents.length;

    const progress = total
        ? Math.round(completed.length / total * 100)
        : 0;

    const greeting = hour < 12
        ? uiT('Buenos días')
        : hour < 19
            ? uiT('Buenas tardes')
            : uiT('Buenas noches');

    return {
        date: today,
        greeting,
        name: profile.name || '',
        total,
        completed,
        pending,
        overdue,
        todayOverdue,
        classes,
        progress,
        nextActivity: pending[0] || null
    };
}

export function getDailyMessage(summary) {
    if (summary.overdue.length > 0) {
        return {
            type: 'attention',
            title: uiT('Un paso a la vez'),
            message: uiFmt("Tienes {{0}} actividad(es) vencida(s). Puedes empezar por la más importante.", summary.overdue.length)
        };
    }

    if (summary.total > 0 && summary.progress === 100) {
        return {
            type: 'success',
            title: uiT('¡Lo lograste!'),
            message: uiT('Completaste todas tus actividades de hoy. Disfruta tu tiempo y reconoce tu esfuerzo.')
        };
    }

    if (summary.progress >= 50) {
        return {
            type: 'progress',
            title: uiT('¡Vas por buen camino!'),
            message: uiT('Ya completaste al menos la mitad de tus actividades. Sigue avanzando a tu ritmo.')
        };
    }

    if (summary.pending.length >= 5) {
        return {
            type: 'busy',
            title: uiT('Organiza tus prioridades'),
            message: uiT('Tienes varias actividades por realizar. Concéntrate en una a la vez.')
        };
    }

    if (summary.total === 0 && summary.classes.length === 0) {
        return {
            type: 'free',
            title: uiT('Un día para ti'),
            message: uiT('No tienes compromisos programados para hoy. Aprovecha para descansar o hacer algo que disfrutes.')
        };
    }

    return {
        type: 'normal',
        title: uiT('Cada pequeño paso cuenta'),
        message: uiT('Organiza tu tiempo, confía en tu esfuerzo y disfruta el proceso.')
    };
}
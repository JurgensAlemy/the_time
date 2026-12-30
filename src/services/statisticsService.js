import { db } from './database';

import {
    format,
    startOfWeek,
    endOfWeek,
    startOfMonth,
    endOfMonth,
    subDays,
    subWeeks,
    subMonths
} from 'date-fns';

export function getStatisticsPeriod(period, now = new Date()) {
    let start;
    let end = now;

    switch (period) {
        case 'week':
            start = startOfWeek(now, { weekStartsOn: 1 });
            end = endOfWeek(now, { weekStartsOn: 1 });
            break;

        case 'month':
            start = startOfMonth(now);
            end = endOfMonth(now);
            break;

        case 'last30':
            start = subDays(now, 29);
            break;

        default:
            return {
                start: null,
                end: null
            };
    }

    return {
        start: format(start, 'yyyy-MM-dd'),
        end: format(end, 'yyyy-MM-dd')
    };
}

export function isOverdue(event, now = new Date()) {
    if (event.status === 'completed') return false;

    const deadline = event.allDay ||
        (!event.endTime && !event.time)
        ? new Date(`${event.date}T23:59:59.999`)
        : new Date(
            `${event.date}T${event.endTime || event.time}:00`
        );

    return deadline < now;
}

export function getActivityStatus(event, now = new Date()) {
    if (event.status === 'completed') {
        return 'completed';
    }

    if (isOverdue(event, now)) {
        return 'overdue';
    }

    return 'pending';
}

export async function getStatistics(
    period = 'week',
    profile = {},
    now = new Date()
) {
    const { start, end } = getStatisticsPeriod(period, now);

    const allEvents = await db.events.toArray();

    const events = allEvents.filter(event => {
        if (
            !profile.studiesEnabled &&
            event.source === 'academicTask'
        ) {
            return false;
        }

        if (start && event.date < start) return false;
        if (end && event.date > end) return false;

        return true;
    });

    const completed = events.filter(
        event => event.status === 'completed'
    ).length;

    const overdue = events.filter(
        event => isOverdue(event, now)
    ).length;

    const pending = events.filter(
        event =>
            event.status !== 'completed' &&
            !isOverdue(event, now)
    ).length;

    const total = events.length;

    const completionRate = total
        ? Math.round((completed / total) * 100)
        : 0;

    return {
        total,
        completed,
        pending,
        overdue,
        completionRate,
        events,
        start,
        end
    };
}

export async function getStatisticsComparison(
    period,
    profile,
    now = new Date()
) {
    if (period === 'all') return null;

    let previousDate;

    switch (period) {
        case 'week':
            previousDate = subWeeks(now, 1);
            break;

        case 'month':
            previousDate = subMonths(now, 1);
            break;

        case 'last30':
            previousDate = subDays(now, 30);
            break;

        default:
            return null;
    }

    const current = await getStatistics(period, profile, now);

    const previous = await getStatistics(
        period,
        profile,
        previousDate
    );

    return {
        current,
        previous,
        difference:
            current.completionRate - previous.completionRate,
        completedDifference:
            current.completed - previous.completed
    };
}
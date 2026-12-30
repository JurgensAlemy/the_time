import { Capacitor, registerPlugin } from '@capacitor/core';
import { db } from './database';

import {
    getDailySummary,
    getDailyMessage
} from './dailySummaryService';

const TheTimeWidget = registerPlugin('TheTimeWidget');

let syncQueue = Promise.resolve();

export function syncAndroidWidget(profile = {}) {

    if (Capacitor.getPlatform() !== 'android') {
        return Promise.resolve();
    }

    const task = syncQueue.then(async () => {

        const summary = await getDailySummary(profile);
        const message = getDailyMessage(summary);

        const theme = document.documentElement
            .getAttribute('data-theme') === 'light'
            ? 'light'
            : 'dark';

        const allEvents = await db.events.toArray();

        const events = allEvents
            .filter(event =>
                !event.archivedAt &&
                (
                    profile.studiesEnabled ||
                    event.source !== 'academicTask'
                )
            )
            .map(event => ({
                title: event.title || '',
                date: event.date || '',
                time: event.time || '',
                endTime: event.endTime || '',
                allDay: Boolean(event.allDay),
                status: event.status || 'pending'
            }));

        const cycles = profile.studiesEnabled
            ? await db.cycles.toArray()
            : [];

        const schedules = profile.studiesEnabled
            ? await db.schedules.toArray()
            : [];

        const academicData = {
            cycles: cycles
                .filter(cycle =>
                    cycle.active && !cycle.archivedAt
                )
                .map(cycle => ({
                    id: Number(cycle.id),
                    startDate: cycle.startDate,
                    endDate: cycle.endDate
                })),

            schedules: schedules.map(schedule => ({
                cycleId: Number(schedule.cycleId),
                day: Number(schedule.day)
            }))
        };

        const activities = summary.pending
            .slice(0, 3)
            .map(event => {
                const time = event.allDay
                    ? 'Todo el día'
                    : event.time || 'Sin hora';

                return `${time} · ${event.title}`;
            })
            .join('\n');

        await TheTimeWidget.updateData({
            date: summary.date,
            name: profile.name || '',
            accent: profile.favoriteColor || '#8b7cf6',
            theme,
            greeting: summary.greeting,
            message: message.title,
            progress: summary.progress,
            pending: summary.pending.length,
            completed: summary.completed.length,
            overdue: summary.overdue.length,
            activities: activities ||
                'No tienes actividades pendientes',
            eventsJson: JSON.stringify(events),
            classesCount: summary.classes.length,
            academicJson: JSON.stringify(academicData)
        });
    });

    syncQueue = task.catch(() => { });

    return task;
}

export async function getPendingWidgetTarget() {

    if (Capacitor.getPlatform() !== 'android') {
        return '';
    }

    const result = await TheTimeWidget.getPendingTarget();

    return result.target || '';
}
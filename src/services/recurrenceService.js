import { uiT } from './i18n';
import { db } from './database';

import {
    format,
    parseISO,
    addDays,
    addMonths,
    addYears,
    differenceInCalendarDays,
    isValid
} from 'date-fns';

import {
    scheduleEventNotifications,
    cancelEventNotifications
} from './notificationService';

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export const recurrenceOptions = [
    { value: 'none', label: uiT('No repetir') },
    { value: 'daily', label: uiT('Diariamente') },
    { value: 'weekly', label: uiT('Semanalmente') },
    { value: 'monthly', label: uiT('Mensualmente') },
    { value: 'yearly', label: uiT('Anualmente') },
    { value: 'custom', label: uiT('Personalizada') }
];

export const recurrenceDays = [
    { value: 1, label: uiT('Lun') },
    { value: 2, label: uiT('Mar') },
    { value: 3, label: uiT('Mié') },
    { value: 4, label: uiT('Jue') },
    { value: 5, label: uiT('Vie') },
    { value: 6, label: uiT('Sáb') },
    { value: 0, label: uiT('Dom') }
];

export function getDefaultRecurrence() {
    return {
        frequency: 'none',
        interval: 1,
        customUnit: 'days',
        weekdays: [],
        endType: 'never',
        endDate: ''
    };
}

export function validateRecurrence(recurrence, startDate) {
    if (!recurrence || recurrence.frequency === 'none') {
        return;
    }

    const start = parseISO(startDate);

    if (!isValid(start)) {
        throw new Error('La fecha inicial no es válida.');
    }

    if (!recurrenceOptions.some(
        option => option.value === recurrence.frequency
    )) {
        throw new Error('La frecuencia no es válida.');
    }

    const interval = Number(recurrence.interval);

    if (
        !Number.isInteger(interval) ||
        interval < 1 ||
        interval > 365
    ) {
        throw new Error('El intervalo debe estar entre 1 y 365.');
    }

    if (recurrence.frequency === 'custom') {
        if (!['days', 'weekdays'].includes(recurrence.customUnit)) {
            throw new Error('Selecciona un tipo de repetición.');
        }

        if (recurrence.customUnit === 'weekdays') {
            const days = recurrence.weekdays;

            if (
                !Array.isArray(days) ||
                !days.length ||
                days.some(day =>
                    !Number.isInteger(day) || day < 0 || day > 6
                )
            ) {
                throw new Error('Selecciona días válidos de la semana.');
            }
        }
    }

    if (recurrence.endType === 'date') {
        const end = parseISO(recurrence.endDate || '');

        if (!isValid(end) || end < start) {
            throw new Error(
                'La fecha final no puede ser anterior a la inicial.'
            );
        }
    }
}

export function generateOccurrenceDates(
    recurrence,
    startDate,
    untilDate
) {
    validateRecurrence(recurrence, startDate);

    const start = parseISO(startDate);
    const limit = parseISO(untilDate);

    if (!isValid(start) || !isValid(limit)) {
        throw new Error('El rango de fechas no es válido.');
    }

    if (limit < start) return [];

    if (!recurrence || recurrence.frequency === 'none') {
        return [startDate];
    }

    let end = limit;

    if (recurrence.endType === 'date') {
        const configuredEnd = parseISO(recurrence.endDate);

        if (configuredEnd < end) {
            end = configuredEnd;
        }
    }

    const dates = new Set();
    const interval = Number(recurrence.interval || 1);
    const frequency = recurrence.frequency;

    dates.add(startDate);

    if (
        frequency === 'monthly' ||
        frequency === 'yearly'
    ) {
        for (let index = 1; ; index++) {
            const date = frequency === 'monthly'
                ? addMonths(start, index * interval)
                : addYears(start, index * interval);

            if (date > end) break;

            dates.add(format(date, 'yyyy-MM-dd'));
        }
    } else {
        let current = addDays(start, 1);

        while (current <= end) {
            const elapsed = differenceInCalendarDays(
                current,
                start
            );

            let matches = false;

            if (frequency === 'daily') {
                matches = elapsed % interval === 0;
            }

            if (frequency === 'weekly') {
                matches = elapsed % (7 * interval) === 0;
            }

            if (frequency === 'custom') {
                if (recurrence.customUnit === 'weekdays') {
                    matches = recurrence.weekdays.includes(
                        current.getDay()
                    );
                } else {
                    matches = elapsed % interval === 0;
                }
            }

            if (matches) {
                dates.add(format(current, 'yyyy-MM-dd'));
            }

            current = addDays(current, 1);
        }
    }

    return [...dates].sort();
}

export async function getRecurringSeries() {
    return await db.recurringEvents.toArray();
}

export async function getRecurringSeriesById(id) {
    return await db.recurringEvents.get(Number(id));
}

export async function getSeriesOccurrences(seriesId) {
    return await db.events
        .where('seriesId')
        .equals(Number(seriesId))
        .sortBy('date');
}

export async function generateSeriesOccurrences(
    seriesId,
    referenceDate = new Date()
) {
    const createdIds = [];

    await db.transaction(
        'rw',
        db.recurringEvents,
        db.events,
        db.recurrenceExceptions,
        async () => {
            const series = await getRecurringSeriesById(seriesId);

            if (!series || !series.active) return;

            const today = format(referenceDate, 'yyyy-MM-dd');

            const baseDate = series.startDate > today
                ? parseISO(series.startDate)
                : parseISO(today);

            const untilDate = format(
                addMonths(baseDate, 3),
                'yyyy-MM-dd'
            );

            const dates = generateOccurrenceDates(
                series.recurrence,
                series.startDate,
                untilDate
            ).filter(date =>
                date >= today || date === series.startDate
            );

            for (const date of dates) {
                const exception = await db.recurrenceExceptions
                    .where('[seriesId+occurrenceDate]')
                    .equals([series.id, date])
                    .first();

                if (exception) continue;
                const existing = await db.events
                    .where('[seriesId+occurrenceDate]')
                    .equals([series.id, date])
                    .first();

                if (existing) continue;

                const now = new Date().toISOString();

                const occurrenceTemplate = {
                    ...series.template
                };

                for (const change of series.futureChanges || []) {
                    if (date >= change.fromDate) {
                        Object.assign(
                            occurrenceTemplate,
                            change.fields
                        );
                    }
                }

                const id = await db.events.add({
                    ...occurrenceTemplate,
                    seriesId: series.id,
                    occurrenceDate: date,
                    date,
                    status: 'pending',
                    completedAt: null,
                    createdAt: now,
                    updatedAt: now
                });

                createdIds.push(id);
            }
        });

    return createdIds;
}

export async function createRecurringEvent(event) {
    const { recurrence, ...template } = event;

    validateRecurrence(recurrence, event.date);

    if (!recurrence || recurrence.frequency === 'none') {
        throw new Error('Selecciona una frecuencia de repetición.');
    }

    if (event.source === 'academicTask') {
        throw new Error(
            'Las tareas académicas no admiten recurrencias.'
        );
    }

    const now = new Date().toISOString();

    const seriesId = await db.transaction(
        'rw',
        db.recurringEvents,
        db.events,
        db.recurrenceExceptions,
        async () => {
            const id = await db.recurringEvents.add({
                frequency: recurrence.frequency,
                recurrence: { ...recurrence },
                startDate: event.date,
                endDate: recurrence.endType === 'date'
                    ? recurrence.endDate
                    : null,
                active: 1,
                template,
                createdAt: now,
                updatedAt: now
            });

            await generateSeriesOccurrences(id);

            return id;
        }
    );

    const occurrences = await getSeriesOccurrences(seriesId);

    const notificationLimit = addDays(new Date(), 30);

    for (const occurrence of occurrences) {
        const occurrenceDate = parseISO(occurrence.date);

        if (occurrenceDate > notificationLimit) continue;

        try {
            await scheduleEventNotifications(occurrence);
        } catch (error) {
            console.error(
                'Error al programar recordatorio recurrente:',
                error
            );
        }
    }

    return seriesId;
}

export async function deleteRecurringOccurrence(
    eventId,
    scope = 'single'
) {
    const event = await db.events.get(Number(eventId));

    if (!event?.seriesId) {
        throw new Error('No se encontró la actividad recurrente.');
    }

    if (!['single', 'future', 'all'].includes(scope)) {
        throw new Error('Opción de eliminación inválida.');
    }

    const series = await getRecurringSeriesById(event.seriesId);

    if (!series) {
        throw new Error('No se encontró la serie.');
    }

    const occurrences = await getSeriesOccurrences(series.id);

    const selectedDate = event.occurrenceDate;

    const targets = occurrences.filter(item => {
        if (scope === 'all') return true;

        if (scope === 'future') {
            return item.date >= event.date;
        }

        return item.id === event.id;
    });

    for (const item of targets) {
        await cancelEventNotifications(item.id);
    }

    await db.transaction(
        'rw',
        db.events,
        db.recurringEvents,
        db.recurrenceExceptions,
        db.reminders,
        async () => {
            const now = new Date().toISOString();

            if (scope === 'single' || scope === 'future') {
                for (const item of targets) {
                    const existing = await db.recurrenceExceptions
                        .where('[seriesId+occurrenceDate]')
                        .equals([series.id, item.occurrenceDate])
                        .first();

                    if (!existing) {
                        await db.recurrenceExceptions.add({
                            seriesId: series.id,
                            occurrenceDate: item.occurrenceDate,
                            createdAt: now
                        });
                    }
                }
            }

            if (scope === 'future') {
                const endDate = format(
                    addDays(parseISO(event.date), -1),
                    'yyyy-MM-dd'
                );

                await db.recurringEvents.update(series.id, {
                    active: 0,
                    endDate,
                    recurrence: {
                        ...series.recurrence,
                        endType: 'date',
                        endDate
                    },
                    updatedAt: now
                });
            }

            for (const item of targets) {
                await db.reminders
                    .where('eventId')
                    .equals(item.id)
                    .delete();

                await db.events.delete(item.id);
            }

            if (scope === 'all') {
                await db.recurrenceExceptions
                    .where('seriesId')
                    .equals(series.id)
                    .delete();

                await db.recurringEvents.delete(series.id);
            }
        }
    );

    return targets.length;
}

export function getRecurringEditableFields(changes) {
    const allowedFields = [
        'title',
        'description',
        'category',
        'time',
        'endTime',
        'location',
        'priority',
        'reminders',
        'allDay'
    ];

    const result = {};

    for (const field of allowedFields) {
        if (
            Object.prototype.hasOwnProperty.call(
                changes,
                field
            )
        ) {
            result[field] = changes[field];
        }
    }

    return result;
}

export async function updateRecurringOccurrence(
    eventId,
    changes
) {
    const event = await db.events.get(Number(eventId));

    if (!event?.seriesId) {
        throw new Error(
            'No se encontró la actividad recurrente.'
        );
    }

    const fields = getRecurringEditableFields(changes);

    if (changes.date !== undefined) {
        fields.date = changes.date;
    }

    await db.events.update(event.id, {
        ...fields,
        updatedAt: new Date().toISOString()
    });

    const updatedEvent = await db.events.get(event.id);

    try {
        await scheduleEventNotifications(updatedEvent);
    } catch (error) {
        console.error(
            'Error al actualizar recordatorios:',
            error
        );
    }

    return 1;
}

export async function updateRecurringSeries(
    eventId,
    changes,
    scope = 'all'
) {
    const event = await db.events.get(Number(eventId));

    if (!event?.seriesId) {
        throw new Error('No se encontró la actividad recurrente.');
    }

    if (!['all', 'future'].includes(scope)) {
        throw new Error('Opción de edición inválida.');
    }

    const series = await getRecurringSeriesById(event.seriesId);

    if (!series) {
        throw new Error('No se encontró la serie.');
    }

    const fields = getRecurringEditableFields(changes);
    const now = new Date().toISOString();

    const targets = await db.transaction(
        'rw',
        db.events,
        db.recurringEvents,
        async () => {
            const occurrences = await getSeriesOccurrences(series.id);

            const selected = occurrences.filter(item =>
                item.status !== 'completed' &&
                (
                    scope === 'all' ||
                    item.date >= event.date
                )
            );

            const templateChanges = scope === 'all'
                ? {
                    template: {
                        ...series.template,
                        ...fields
                    },
                    futureChanges: []
                }
                : {
                    futureChanges: [
                        ...(series.futureChanges || []),
                        {
                            fromDate: event.date,
                            fields
                        }
                    ]
                };

            await db.recurringEvents.update(series.id, {
                ...templateChanges,
                updatedAt: now
            });

            for (const item of selected) {
                await db.events.update(item.id, {
                    ...fields,
                    updatedAt: now
                });
            }

            return selected;
        }
    );

    for (const item of targets) {
        try {
            const updated = await db.events.get(item.id);

            if (updated) {
                await scheduleEventNotifications(updated);
            }
        } catch (error) {
            console.error(
                'Error al actualizar recordatorios:',
                error
            );
        }
    }

    return targets.length;
}

export async function renewRecurringEvents(
    referenceDate = new Date()
) {
    const series = await getRecurringSeries();

    const results = [];

    for (const item of series) {
        if (!item.active) continue;

        try {
            const createdIds = await generateSeriesOccurrences(
                item.id,
                referenceDate
            );

            results.push({
                seriesId: item.id,
                status: 'success',
                created: createdIds.length
            });

        } catch (error) {
            console.error(
                'Error al renovar serie recurrente:',
                error
            );

            results.push({
                seriesId: item.id,
                status: 'error',
                created: 0,
                error: error.message
            });
        }
    }

    return results;
}

export async function syncRecurringNotifications() {
    if (!Capacitor.isNativePlatform()) return;

    const pending = await LocalNotifications.getPending();

    const now = new Date();
    const limit = addDays(now, 30);

    const events = await db.events.toArray();

    const recurring = events.filter(event =>
        event.seriesId &&
        event.status === 'pending' &&
        event.reminders?.length > 0
    );

    for (const event of recurring) {
        const eventDate = new Date(
            `${event.date}T${event.time || '09:00'}:00`
        );

        if (!isValid(eventDate)) continue;

        const expectedTimes = [...new Set(event.reminders)]
            .map(minutes =>
                eventDate.getTime() - Number(minutes) * 60000
            )
            .filter(time => time > now.getTime());

        if (!expectedTimes.some(time => time <= limit.getTime())) {
            continue;
        }

        const existing = pending.notifications.filter(
            notification =>
                Number(notification.extra?.eventId) === event.id
        );

        const existingTimes = new Set(
            existing.map(notification =>
                new Date(notification.schedule?.at).getTime()
            )
        );

        const needsSync = expectedTimes.some(
            time => !existingTimes.has(time)
        );

        if (!needsSync) continue;

        try {
            await scheduleEventNotifications(event);
        } catch (error) {
            console.error(
                'Error al sincronizar recordatorio recurrente:',
                error
            );
        }
    }
}
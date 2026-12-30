import { supabase } from './supabaseClient';

import {
    getAccountSession,
    getLastKnownAccountId
} from './authService';

import { getCoupleStatus } from './coupleService';
import { isNetworkConnected } from './networkService';

const ALLOWED_DAYS = new Set([0, 1, 3, 7]);

function parseLocalDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/
        .exec(String(value || ''));

    if (!match) return null;

    const [, year, month, day] = match.map(Number);

    const date = new Date(
        year,
        month - 1,
        day
    );

    if (
        date.getFullYear() !== year ||
        date.getMonth() !== month - 1 ||
        date.getDate() !== day
    ) {
        return null;
    }

    return { year, month, day };
}

function parseTime(value) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/
        .exec(value || '09:00');

    if (!match) return null;

    return {
        hours: Number(match[1]),
        minutes: Number(match[2])
    };
}

function buildOccurrence(parts, year, time) {
    const lastDay = new Date(
        year,
        parts.month,
        0
    ).getDate();

    return new Date(
        year,
        parts.month - 1,
        Math.min(parts.day, lastDay),
        time.hours,
        time.minutes,
        0,
        0
    );
}

export function buildSharedReminderPlan({
    accountId,
    coupleId,
    dates = [],
    letters = [],
    now = Date.now()
}) {
    const currentTime = new Date(now).getTime();

    if (
        !accountId ||
        !coupleId ||
        !Number.isFinite(currentTime)
    ) {
        return [];
    }

    const today = new Date(currentTime);
    today.setHours(0, 0, 0, 0);

    const reminders = new Map();

    function addReminder({
        kind,
        sourceId,
        date,
        title,
        body
    }) {
        const timestamp = date.getTime();

        if (
            !Number.isFinite(timestamp) ||
            timestamp <= currentTime
        ) {
            return;
        }

        const scheduledAt = date.toISOString();

        const key = [
            accountId,
            coupleId,
            kind,
            sourceId,
            scheduledAt
        ].join(':');

        reminders.set(key, {
            key,
            accountId,
            coupleId,
            kind,
            sourceId,
            title,
            body,
            scheduledAt
        });
    }

    // Recordatorios de fechas especiales.
    for (const item of dates) {
        if (
            !item.id ||
            item.couple_id !== coupleId ||
            item.kind !== 'special_date' ||
            item.deleted_at ||
            item.reminder_enabled !== true
        ) {
            continue;
        }

        const parts = parseLocalDate(item.date);
        const time = parseTime(item.reminder_time);

        if (!parts || !time) continue;

        const days = [...new Set(
            (item.reminder_days || [])
                .map(Number)
                .filter(value => ALLOWED_DAYS.has(value))
        )];

        if (!days.length) continue;

        let firstYear = parts.year;

        if (item.annual) {
            firstYear = Math.max(
                parts.year,
                today.getFullYear()
            );

            const firstDate = buildOccurrence(
                parts,
                firstYear,
                { hours: 0, minutes: 0 }
            );

            if (firstDate < today) {
                firstYear++;
            }
        }

        const years = item.annual ? 5 : 1;

        for (let offset = 0; offset < years; offset++) {
            const occurrence = buildOccurrence(
                parts,
                firstYear + offset,
                time
            );

            for (const previousDays of days) {
                const reminderDate = new Date(occurrence);

                reminderDate.setDate(
                    reminderDate.getDate() - previousDays
                );

                const message = previousDays === 0
                    ? '¡Hoy es un día especial para ustedes!'
                    : previousDays === 1
                        ? 'Mañana es una fecha especial.'
                        : `Faltan ${previousDays} días para esta fecha especial.`;

                addReminder({
                    kind: 'special_date',
                    sourceId: item.id,
                    date: reminderDate,
                    title: item.title,
                    body: message
                });
            }
        }
    }

    // Recordatorios de apertura de cartas.
    for (const letter of letters) {
        if (
            !letter.id ||
            letter.couple_id !== coupleId ||
            letter.recipient_id !== accountId ||
            letter.opened_at ||
            letter.rejected_at ||
            letter.reminder_enabled !== true ||
            !letter.opens_at ||
            !letter.reminder_at
        ) {
            continue;
        }

        const opensAt = Date.parse(letter.opens_at);
        const reminderAt = Date.parse(letter.reminder_at);

        if (
            !Number.isFinite(opensAt) ||
            !Number.isFinite(reminderAt)
        ) {
            continue;
        }

        // Nunca avisar antes de la apertura permitida.
        const scheduledDate = new Date(
            Math.max(opensAt, reminderAt)
        );

        addReminder({
            kind: 'letter',
            sourceId: letter.id,
            date: scheduledDate,
            title: 'Ha llegado el día de tu carta',
            body: `Es hora de consultar "${letter.title}" en The Time.`
        });
    }

    return [...reminders.values()].sort(
        (a, b) =>
            Date.parse(a.scheduledAt) -
            Date.parse(b.scheduledAt)
    );
}

async function fetchAll(makeQuery, accountId) {
    const rows = [];
    let cursor = null;

    while (true) {
        if (
            getLastKnownAccountId() !== accountId
        ) {
            throw new Error('La cuenta ha cambiado.');
        }

        let query = makeQuery()
            .order('id', { ascending: true })
            .limit(100);

        if (cursor) {
            query = query.gt('id', cursor);
        }

        const { data, error } = await query;

        if (error) throw error;

        const page = data ?? [];

        rows.push(...page);

        if (page.length < 100) break;

        cursor = page[page.length - 1].id;
    }

    return rows;
}

export async function getSharedReminderPlan() {
    if (
        !supabase ||
        !(await isNetworkConnected())
    ) {
        throw new Error(
            'Necesitas conexión para actualizar los recordatorios compartidos.'
        );
    }

    const session = await getAccountSession();
    const accountId = session?.user?.id;

    if (!accountId) {
        throw new Error('Debes iniciar sesión.');
    }

    const status = await getCoupleStatus();

    if (
        getLastKnownAccountId() !== accountId
    ) {
        throw new Error('La cuenta ha cambiado.');
    }

    if (
        !status ||
        typeof status.linked !== 'boolean'
    ) {
        throw new Error('No se pudo comprobar la vinculación.');
    }

    if (!status.linked) {
        return {
            accountId,
            coupleId: null,
            reminders: []
        };
    }

    const coupleId = status.couple_id;

    if (!coupleId) {
        throw new Error('Vinculación inválida.');
    }

    const [dates, letters] = await Promise.all([
        fetchAll(
            () => supabase
                .from('shared_plans')
                .select(`
                    id,
                    couple_id,
                    kind,
                    title,
                    date,
                    annual,
                    reminder_enabled,
                    reminder_time,
                    reminder_days,
                    deleted_at
                `)
                .eq('couple_id', coupleId)
                .eq('kind', 'special_date')
                .eq('reminder_enabled', true)
                .is('deleted_at', null),
            accountId
        ),

        fetchAll(
            () => supabase
                .from('shared_letters')
                .select(`
                    id,
                    couple_id,
                    recipient_id,
                    title,
                    opens_at,
                    reminder_at,
                    reminder_enabled,
                    opened_at,
                    rejected_at
                `)
                .eq('couple_id', coupleId)
                .eq('recipient_id', accountId)
                .eq('reminder_enabled', true)
                .is('opened_at', null)
                .is('rejected_at', null),
            accountId
        )
    ]);

    const currentStatus = await getCoupleStatus();

    if (
        getLastKnownAccountId() !== accountId ||
        !currentStatus?.linked ||
        currentStatus.couple_id !== coupleId
    ) {
        throw new Error(
            'La cuenta o la vinculación ha cambiado.'
        );
    }

    return {
        accountId,
        coupleId,
        reminders: buildSharedReminderPlan({
            accountId,
            coupleId,
            dates,
            letters
        })
    };
}
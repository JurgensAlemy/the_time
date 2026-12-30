import { supabase } from './supabaseClient';
import { getAccountSession } from './authService';
import { getCoupleStatus } from './coupleService';

import {
    saveSharedPlanSnapshot
} from './sharedPlanCacheService';

const categories = {
    wish: [
        'travel', 'date', 'shopping',
        'experience', 'other'
    ],
    special_date: [
        'anniversary', 'birthday', 'romantic',
        'celebration', 'other'
    ]
};

async function verifyAccount(accountId) {
    const session = await getAccountSession();

    if (
        !accountId ||
        session?.user?.id !== accountId
    ) {
        throw new Error('La cuenta ha cambiado.');
    }
}

async function verifyScope({
    accountId,
    coupleId,
    kind
}) {
    if (!supabase) {
        throw new Error('Nuestro espacio no está disponible.');
    }

    if (
        !coupleId ||
        !Object.hasOwn(categories, kind)
    ) {
        throw new Error('Datos compartidos inválidos.');
    }

    await verifyAccount(accountId);

    const status = await getCoupleStatus();

    if (
        !status?.linked ||
        status.couple_id !== coupleId
    ) {
        throw new Error('La vinculación ha cambiado.');
    }

    await verifyAccount(accountId);
}

function validateDate(value) {
    if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        throw new Error('Selecciona una fecha válida.');
    }

    const parsed = new Date(`${value}T00:00:00Z`);

    if (
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== value
    ) {
        throw new Error('Selecciona una fecha válida.');
    }

    return value;
}

export function cleanSharedPlanValues(kind, values) {
    const title = String(values?.title ?? '').trim();

    const description =
        String(values?.description ?? '').trim();

    if (!title || title.length > 100) {
        throw new Error(
            'El título debe tener entre 1 y 100 caracteres.'
        );
    }

    if (description.length > 2000) {
        throw new Error(
            'La descripción no puede superar 2000 caracteres.'
        );
    }

    if (
        !Object.hasOwn(categories, kind) ||
        !categories[kind].includes(values.category)
    ) {
        throw new Error('Selecciona una categoría válida.');
    }

    const common = {
        title,
        description,
        category: values.category
    };

    if (kind === 'wish') {
        return {
            ...common,
            date: values.targetDate
                ? validateDate(values.targetDate)
                : null,

            annual: false,
            reminder_enabled: false,
            reminder_time: null,
            reminder_days: []
        };
    }

    const reminderEnabled =
        values.reminderEnabled === true;

    const reminderTime =
        values.reminderTime || null;

    const reminderDays = [
        ...new Set(values.reminderDays ?? [])
    ].sort((a, b) => a - b);

    if (
        reminderDays.some(day =>
            ![0, 1, 3, 7].includes(day)
        )
    ) {
        throw new Error('Recordatorios inválidos.');
    }

    if (
        reminderTime &&
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)
    ) {
        throw new Error('Selecciona una hora válida.');
    }

    if (
        reminderEnabled &&
        (!reminderTime || !reminderDays.length)
    ) {
        throw new Error('Configura los recordatorios.');
    }

    return {
        ...common,
        date: validateDate(values.date),
        annual: values.annual === true,
        reminder_enabled: reminderEnabled,
        reminder_time: reminderTime,
        reminder_days: reminderDays
    };
}


export async function getSharedPlans(context) {
    await verifyScope(context);

    const requestStartedAt = Date.now();

    const { data, error } = await supabase
        .from('shared_plans')
        .select('*')
        .eq('couple_id', context.coupleId)
        .eq('kind', context.kind)
        .is('deleted_at', null)
        .order('date', {
            ascending: true,
            nullsFirst: false
        })
        .order('created_at', {
            ascending: false
        });

    if (error) throw error;

    await verifyAccount(context.accountId);

    try {
        await saveSharedPlanSnapshot({
            ...context,
            plans: data ?? [],
            requestStartedAt
        });
    } catch (cacheError) {
        console.warn(
            'No se pudo actualizar la copia local.',
            cacheError
        );
    }

    await verifyAccount(context.accountId);

    return data ?? [];
}


export async function createSharedPlan({
    accountId,
    coupleId,
    kind,
    values,
    planId = crypto.randomUUID()
}) {
    await verifyScope({
        accountId,
        coupleId,
        kind
    });

    const payload = cleanSharedPlanValues(
        kind,
        values
    );

    const { data, error } = await supabase
        .from('shared_plans')
        .insert({
            ...payload,
            id: planId,
            couple_id: coupleId,
            author_id: accountId,
            kind,
            status: 'pending'
        })
        .select('*')
        .single();

    if (error) throw error;

    await verifyAccount(accountId);

    return data;
}


async function modifySharedPlan({
    accountId,
    coupleId,
    kind,
    planId,
    expectedUpdatedAt,
    changes
}) {
    await verifyScope({
        accountId,
        coupleId,
        kind
    });

    if (!planId || !expectedUpdatedAt) {
        throw new Error(
            'Actualiza el registro antes de modificarlo.'
        );
    }

    const { data, error } = await supabase
        .from('shared_plans')
        .update(changes)
        .eq('id', planId)
        .eq('couple_id', coupleId)
        .eq('author_id', accountId)
        .eq('kind', kind)
        .eq('updated_at', expectedUpdatedAt)
        .is('deleted_at', null)
        .select('*')
        .maybeSingle();

    if (error) throw error;

    await verifyAccount(accountId);

    if (!data) {
        throw new Error(
            'El registro cambió o ya no está disponible. Actualiza e inténtalo nuevamente.'
        );
    }

    return data;
}


export async function updateSharedPlan({
    values,
    ...context
}) {
    return modifySharedPlan({
        ...context,
        changes: cleanSharedPlanValues(
            context.kind,
            values
        )
    });
}


export async function setSharedWishStatus({
    completed,
    ...context
}) {
    if (context.kind !== 'wish') {
        throw new Error('Este registro no es un deseo.');
    }

    return modifySharedPlan({
        ...context,
        changes: {
            status: completed
                ? 'completed'
                : 'pending'
        }
    });
}


export async function deleteSharedPlan(context) {
    return modifySharedPlan({
        ...context,
        changes: {
            deleted_at: new Date().toISOString()
        }
    });
}
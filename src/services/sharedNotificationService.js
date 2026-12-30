import { supabase } from './supabaseClient';

import {
    getAccountSession,
    getLastKnownAccountId
} from './authService';

import {
    isNetworkConnected
} from './networkService';

async function verifyAccount(accountId) {
    const session = await getAccountSession();

    if (
        !accountId ||
        session?.user?.id !== accountId ||
        getLastKnownAccountId() !== accountId
    ) {
        throw new Error('La cuenta ha cambiado.');
    }
}

async function verifyContext(accountId, coupleId) {
    if (!supabase || !coupleId) {
        throw new Error(
            'Nuestro espacio no está disponible.'
        );
    }

    if (!(await isNetworkConnected())) {
        throw new Error(
            'Necesitas conexión a internet.'
        );
    }

    await verifyAccount(accountId);
}


export async function getSharedNotifications({
    accountId,
    coupleId
}) {
    await verifyContext(accountId, coupleId);

    const { data, error } = await supabase
        .from('shared_notifications')
        .select('*')
        .eq('recipient_id', accountId)
        .eq('couple_id', coupleId)
        .is('dismissed_at', null)
        .order('created_at', {
            ascending: false
        })
        .limit(100);

    if (error) throw error;

    await verifyAccount(accountId);

    return data ?? [];
}


export async function markSharedNotificationAsRead({
    accountId,
    coupleId,
    notificationId
}) {
    await verifyContext(accountId, coupleId);

    const { error } = await supabase
        .from('shared_notifications')
        .update({
            read_at: new Date().toISOString()
        })
        .eq('id', notificationId)
        .eq('recipient_id', accountId)
        .eq('couple_id', coupleId)
        .is('read_at', null);

    if (error) throw error;

    await verifyAccount(accountId);
}


export async function markAllSharedNotificationsAsRead({
    accountId,
    coupleId
}) {
    await verifyContext(accountId, coupleId);

    const { error } = await supabase
        .from('shared_notifications')
        .update({
            read_at: new Date().toISOString()
        })
        .eq('recipient_id', accountId)
        .eq('couple_id', coupleId)
        .is('read_at', null)
        .is('dismissed_at', null);

    if (error) throw error;

    await verifyAccount(accountId);
}


export async function dismissSharedNotification({
    accountId,
    coupleId,
    notificationId
}) {
    await verifyContext(accountId, coupleId);

    const now = new Date().toISOString();

    const { error } = await supabase
        .from('shared_notifications')
        .update({
            dismissed_at: now,
            read_at: now
        })
        .eq('id', notificationId)
        .eq('recipient_id', accountId)
        .eq('couple_id', coupleId);

    if (error) throw error;

    await verifyAccount(accountId);
}
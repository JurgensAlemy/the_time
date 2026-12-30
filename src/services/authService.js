
import { supabase } from './supabaseClient';
import { Capacitor } from '@capacitor/core';

let lastKnownAccountId = null;

export function getLastKnownAccountId() {
    return lastKnownAccountId;
}

function requireSupabase() {
    if (!supabase) {
        throw new Error(
            'El servicio de cuentas no está disponible.'
        );
    }

    return supabase;
}

export async function registerAccount({
    name,
    email,
    password
}) {
    const client = requireSupabase();

    const { data, error } = await client.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
            emailRedirectTo: Capacitor.isNativePlatform()
                ? 'com.kalheb.thetime://auth/callback'
                : window.location.origin,
            data: {
                display_name: name.trim()
            }
        }
    });

    if (error) throw error;

    return data;
}

export async function loginAccount({
    email,
    password
}) {
    const client = requireSupabase();

    const { data, error } =
        await client.auth.signInWithPassword({
            email: email.trim().toLowerCase(),
            password
        });

    if (error) throw error;

    return data;
}

export async function logoutAccount() {
    const client = requireSupabase();
    const push = await import('./sharedPushService');

    try {
        await push.prepareSharedPushLogout().catch(() => {
            console.warn('Revocación push pendiente.');
        });

        const { error } = await client.auth.signOut({
            scope: 'local'
        });

        if (error) throw error;

    } finally {
        push.completeSharedPushLogout();
    }
}

export async function getAccountSession() {
    if (!supabase) {
        lastKnownAccountId = null;
        return null;
    }

    const { data, error } =
        await supabase.auth.getSession();

    if (error) throw error;

    lastKnownAccountId = data.session?.user?.id || null;

    return data.session;
}

export function subscribeToAccount(callback) {
    if (!supabase) return () => { };

    const { data } =
        supabase.auth.onAuthStateChange(
            (event, session) => {
                lastKnownAccountId = session?.user?.id || null;

                callback(session, event);
            }
        );

    return () => {
        data.subscription.unsubscribe();
    };
}

export async function handleAccountCallback(url) {
    const callback = new URL(url);

    const isAndroidCallback =
        callback.protocol === 'com.kalheb.thetime:' &&
        callback.hostname === 'auth' &&
        callback.pathname === '/callback';

    const isWebCallback =
        !Capacitor.isNativePlatform() &&
        callback.origin === window.location.origin &&
        callback.pathname === '/';

    if (!isAndroidCallback && !isWebCallback) {
        return false;
    }

    const params = new URLSearchParams(
        callback.hash.substring(1)
    );

    const getParam = key =>
        params.get(key) || callback.searchParams.get(key);

    const callbackError = getParam('error');

    if (callbackError) {
        throw new Error(
            'El enlace no es válido o ha expirado.'
        );
    }

    const accessToken = getParam('access_token');
    const refreshToken = getParam('refresh_token');
    const code = getParam('code');

    if (!accessToken && !refreshToken && !code) {
        return false;
    }

    const client = requireSupabase();

    if (accessToken && refreshToken) {
        const { error } = await client.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken
        });

        if (error) throw error;

        return true;
    }

    if (code) {
        const { error } =
            await client.auth.exchangeCodeForSession(code);

        if (error) throw error;

        return true;
    }

    throw new Error(
        'El enlace de autenticación está incompleto.'
    );
}
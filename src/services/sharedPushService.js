import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

import { supabase } from './supabaseClient';
import { getProfile } from './profileService';
import {
    getAccountSession,
    getLastKnownAccountId
} from './authService';
import { getCoupleStatus } from './coupleService';
import { isNetworkConnected } from './networkService';

import {
    getCachedSharedNotifications,
    syncSharedNotificationInbox,
    changeCachedSharedNotifications
} from './sharedNotificationCacheService';

const STORAGE_KEY = 'thetime:shared-push-installation:v1';

let token = null;
let queue = Promise.resolve();
let logoutInProgress = false;
let lastRegisterRequest = 0;
let lastBinding = '';
let lastBoundAt = 0;

function isAndroid() {
    return Capacitor.getPlatform() === 'android';
}

function isUuid(value) {
    return typeof value === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function enqueue(work) {
    const task = queue.then(work, work);
    queue = task.catch(() => { });
    return task;
}

function readInstallation(create = false) {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (raw) {
        const installation = JSON.parse(raw);

        if (
            !isUuid(installation.id) ||
            !isUuid(installation.secret)
        ) {
            throw new Error('Instalación no válida.');
        }

        return installation;
    }

    if (!create) return null;

    const installation = {
        id: crypto.randomUUID(),
        secret: crypto.randomUUID(),
        accountId: null,
        coupleId: null,
        pendingRevoke: false,
        permissionAsked: false
    };

    saveInstallation(installation);

    return installation;
}

function saveInstallation(installation) {
    localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(installation)
    );
}

async function clearSharedPushTray() {
    const result =
        await PushNotifications.getDeliveredNotifications();

    const notifications = result.notifications.filter(
        item =>
            typeof item.tag === 'string' &&
            item.tag.startsWith('thetime-shared-')
    );

    if (notifications.length) {
        await PushNotifications.removeDeliveredNotifications({
            notifications
        });
    }
}

async function revokeInstallation() {
    const installation = readInstallation();

    if (!installation) return true;

    if (
        !installation.accountId &&
        !installation.pendingRevoke
    ) {
        return true;
    }

    installation.pendingRevoke = true;
    saveInstallation(installation);

    await clearSharedPushTray().catch(() => { });

    if (!supabase || !(await isNetworkConnected())) {
        return false;
    }

    const { error } = await supabase.rpc(
        'revoke_shared_push_installation',
        {
            p_installation_id: installation.id,
            p_installation_secret: installation.secret
        }
    ).abortSignal(AbortSignal.timeout(8000));

    if (error) throw error;

    installation.accountId = null;
    installation.coupleId = null;
    installation.pendingRevoke = false;

    saveInstallation(installation);

    token = null;
    lastBinding = '';
    lastBoundAt = 0;
    lastRegisterRequest = 0;

    await PushNotifications.unregister().catch(() => { });

    return true;
}

export function prepareSharedPushLogout() {
    if (!isAndroid()) return Promise.resolve();

    logoutInProgress = true;

    return enqueue(revokeInstallation);
}

export function completeSharedPushLogout() {
    logoutInProgress = false;

    window.dispatchEvent(
        new Event('thetime:shared-push-changed')
    );
}

async function performSync() {
    if (!isAndroid()) return { native: false };

    if (logoutInProgress || !supabase) return;

    const installation = readInstallation(true);

    if (installation.pendingRevoke) {
        if (!(await revokeInstallation())) return;
    }

    const profile = await getProfile();
    const session = await getAccountSession();
    const accountId = session?.user?.id || null;

    if (
        !accountId ||
        !profile?.onboardingCompleted ||
        !profile?.specialSectionEnabled
    ) {
        await revokeInstallation();
        return;
    }

    const current = readInstallation(true);

    if (
        current.accountId &&
        current.accountId !== accountId
    ) {
        if (!(await revokeInstallation())) return;
    }

    if (!(await isNetworkConnected())) return;

    const status = await getCoupleStatus();

    if (
        !status ||
        status.linked !== true ||
        status.active === false ||
        !isUuid(status.couple_id)
    ) {
        await revokeInstallation();
        return;
    }

    const coupleId = status.couple_id;

    let device = readInstallation(true);

    if (
        device.coupleId &&
        device.coupleId !== coupleId
    ) {
        if (!(await revokeInstallation())) return;
    }

    device = readInstallation(true);

    let permission =
        await PushNotifications.checkPermissions();

    if (
        permission.receive !== 'granted' &&
        !device.permissionAsked &&
        ['prompt', 'prompt-with-rationale'].includes(
            permission.receive
        )
    ) {
        device.permissionAsked = true;
        saveInstallation(device);

        permission =
            await PushNotifications.requestPermissions();
    }

    if (permission.receive !== 'granted') {
        await revokeInstallation();
        return;
    }

    if (
        lastRegisterRequest === 0 ||
        Date.now() - lastRegisterRequest >=
        (token ? 900000 : 30000)
    ) {
        lastRegisterRequest = Date.now();
        await PushNotifications.register();
    }

    if (
        !token ||
        logoutInProgress ||
        getLastKnownAccountId() !== accountId
    ) {
        return;
    }

    const binding = JSON.stringify([
        accountId,
        coupleId,
        token
    ]);

    if (
        binding === lastBinding &&
        Date.now() - lastBoundAt < 300000
    ) {
        return;
    }

    device.accountId = accountId;
    device.coupleId = coupleId;

    saveInstallation(device);

    const { error } = await supabase.rpc(
        'bind_shared_push_device',
        {
            p_account_id: accountId,
            p_installation_id: device.id,
            p_installation_secret: device.secret,
            p_couple_id: coupleId,
            p_token: token
        }
    ).abortSignal(AbortSignal.timeout(8000));

    if (error) throw error;

    lastBinding = binding;
    lastBoundAt = Date.now();

    return { native: true, registered: true };
}

export function syncSharedPushDevice() {
    return enqueue(performSync);
}

export function getSharedPushNotificationId(notification) {
    const data = notification?.data;

    if (
        data?.type !== 'sharedNotification' ||
        !isUuid(data.notificationId)
    ) {
        return null;
    }

    return data.notificationId;
}

export async function resolveSharedPushNotification(
    notificationId,
    accountId,
    { markRead = false } = {}
) {
    if (
        !isUuid(notificationId) ||
        !accountId ||
        getLastKnownAccountId() !== accountId
    ) {
        return null;
    }

    const session = await getAccountSession();
    const profile = await getProfile();

    if (
        session?.user?.id !== accountId ||
        !profile?.specialSectionEnabled ||
        !profile?.onboardingCompleted
    ) {
        return null;
    }

    if (await isNetworkConnected()) {
        await syncSharedNotificationInbox(accountId);
    }

    const items =
        await getCachedSharedNotifications(accountId);

    const item = items.find(
        row =>
            !row.localReminder &&
            row.remoteId === notificationId
    );

    if (
        !item ||
        getLastKnownAccountId() !== accountId
    ) {
        return null;
    }

    if (markRead) {
        await changeCachedSharedNotifications({
            accountId,
            notificationId: item.id
        });
    }

    return item;
}

export async function initializeSharedPushListeners({
    onReceive,
    onAction
}) {
    if (!isAndroid()) return async () => { };

    let active = true;
    const handles = [];

    async function cleanup() {
        active = false;

        await Promise.allSettled(
            handles.map(handle => handle.remove())
        );
    }

    try {
        handles.push(
            await PushNotifications.addListener(
                'registration',
                result => {
                    if (!active || !result?.value) return;

                    token = result.value;

                    void syncSharedPushDevice().catch(() => {
                        console.warn(
                            'Registro push pendiente.'
                        );
                    });
                }
            )
        );

        handles.push(
            await PushNotifications.addListener(
                'registrationError',
                () => {
                    console.warn(
                        'No se pudo registrar el dispositivo.'
                    );
                }
            )
        );

        handles.push(
            await PushNotifications.addListener(
                'pushNotificationReceived',
                notification => {
                    const id =
                        getSharedPushNotificationId(notification);

                    if (active && id) onReceive(id);
                }
            )
        );

        handles.push(
            await PushNotifications.addListener(
                'pushNotificationActionPerformed',
                action => {
                    const id =
                        getSharedPushNotificationId(
                            action.notification
                        );

                    if (active && id) onAction(id);
                }
            )
        );

        return cleanup;
    } catch (error) {
        await cleanup();
        throw error;
    }
}
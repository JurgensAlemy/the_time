import {
    getAccountSession
} from './authService';

import {
    saveCloudProfile
} from './cloudProfileService';

import {
    getProfileLink,
    getPendingProfileSync,
    clearPendingProfileSync
} from './profileLinkService';

import { isNetworkConnected } from './networkService';

let syncQueue = Promise.resolve();

const syncingAccounts = new Set();
const pausedAccounts = new Set();
const listeners = new Set();

function notifySyncChange() {
    listeners.forEach(listener => listener());
}

export function subscribeToProfileSync(listener) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

export function isProfileSyncing(accountId) {
    return syncingAccounts.has(accountId);
}

export async function pauseProfileSync(accountId) {
    pausedAccounts.add(accountId);

    await syncQueue;
}

export function resumeProfileSync(accountId) {
    pausedAccounts.delete(accountId);
}

async function performProfileSync(accountId) {
    if (!accountId) {
        return { status: 'no-account' };
    }

    if (!(await isNetworkConnected())) {
        return { status: 'offline' };
    }

    try {
        const session = await getAccountSession();

        if (session?.user?.id !== accountId) {
            return { status: 'account-changed' };
        }

        const linked = await getProfileLink(accountId);

        if (!linked) {
            return { status: 'not-linked' };
        }

        const pending = await getPendingProfileSync(
            accountId
        );

        if (!pending) {
            return { status: 'up-to-date' };
        }

        const saved = await saveCloudProfile({
            displayName: pending.displayName,
            favoriteColor: pending.favoriteColor,
            expectedAccountId: accountId
        });

        if (saved.id !== accountId) {
            throw new Error('La cuenta ha cambiado.');
        }

        const cleared = await clearPendingProfileSync(
            accountId,
            pending.id
        );

        return {
            status: cleared ? 'synced' : 'pending-changed',
            profile: saved
        };

    } catch (error) {
        console.error(
            'Error al sincronizar el perfil:',
            error
        );

        return {
            status: 'pending'
        };
    }
}

export function syncPendingProfile(accountId) {
    const task = syncQueue.then(async () => {
        if (pausedAccounts.has(accountId)) {
            return { status: 'paused' };
        }

        if (!accountId) {
            return { status: 'no-account' };
        }

        const pending = await getPendingProfileSync(
            accountId
        );

        if (!pending) {
            return { status: 'up-to-date' };
        }

        if (!(await isNetworkConnected())) {
            return { status: 'offline' };
        }

        syncingAccounts.add(accountId);
        notifySyncChange();

        try {
            return await performProfileSync(accountId);
        } finally {
            syncingAccounts.delete(accountId);
            notifySyncChange();
        }
    }).catch(error => {
        console.error(
            'Error al preparar la sincronización:',
            error
        );

        return { status: 'pending' };
    });

    syncQueue = task.catch(() => { });

    return task;
}
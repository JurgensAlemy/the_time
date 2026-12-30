import { db } from './database';

function getLinkKey(accountId) {
    if (!accountId) {
        throw new Error('No hay una cuenta seleccionada.');
    }

    return `profileLink:${accountId}`;
}

export async function getProfileLink(accountId) {
    const setting = await db.settings.get(
        getLinkKey(accountId)
    );

    return setting?.value?.enabled === true;
}

export async function setProfileLink(accountId, enabled) {
    const key = getLinkKey(accountId);

    return db.transaction('rw', db.settings, async () => {
        if (enabled) {
            const settings = await db.settings
                .where('key')
                .startsWith('profileLink:')
                .toArray();

            for (const setting of settings) {
                if (
                    setting.key !== key &&
                    setting.value?.enabled === true
                ) {
                    await db.settings.put({
                        key: setting.key,
                        value: {
                            enabled: false,
                            pending: null
                        }
                    });
                }
            }
        }

        await db.settings.put({
            key,
            value: {
                enabled: Boolean(enabled),
                pending: null
            }
        });

        return Boolean(enabled);
    });
}

export async function queueProfileSync(accountId, profile) {
    const key = getLinkKey(accountId);

    return db.transaction('rw', db.settings, async () => {
        const setting = await db.settings.get(key);

        if (setting?.value?.enabled !== true) {
            return false;
        }

        const displayName = String(
            profile.name ?? ''
        ).trim();

        const favoriteColor = profile.favoriteColor;

        if (
            !displayName ||
            displayName.length > 40 ||
            !/^#[0-9a-fA-F]{6}$/.test(favoriteColor)
        ) {
            throw new Error(
                'Los datos del perfil no son válidos.'
            );
        }

        await db.settings.put({
            key,
            value: {
                ...setting.value,
                pending: {
                    id: crypto.randomUUID(),
                    displayName,
                    favoriteColor,
                    updatedAt: new Date().toISOString()
                }
            }
        });

        return true;
    });
}

export async function getPendingProfileSync(accountId) {
    const setting = await db.settings.get(
        getLinkKey(accountId)
    );

    if (setting?.value?.enabled !== true) {
        return null;
    }

    return setting.value.pending || null;
}

export async function clearPendingProfileSync(
    accountId,
    pendingId
) {
    const key = getLinkKey(accountId);

    return db.transaction('rw', db.settings, async () => {
        const setting = await db.settings.get(key);

        if (
            setting?.value?.enabled !== true ||
            setting.value.pending?.id !== pendingId
        ) {
            return false;
        }

        await db.settings.put({
            key,
            value: {
                ...setting.value,
                pending: null
            }
        });

        return true;
    });
}

export async function getOtherProfileLink(accountId) {
    const key = getLinkKey(accountId);

    const settings = await db.settings
        .where('key')
        .startsWith('profileLink:')
        .toArray();

    const linked = settings.find(setting =>
        setting.key !== key &&
        setting.value?.enabled === true
    );

    if (!linked) {
        return null;
    }

    return {
        accountId: linked.key.slice('profileLink:'.length),
        hasPendingChanges: Boolean(linked.value.pending)
    };
}
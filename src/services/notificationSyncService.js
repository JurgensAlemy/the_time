import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

import {
    isNativeSharedReminder,
    markSharedRemindersUnconfirmed
} from './sharedReminderRegistryService';

import { PushNotifications } from '@capacitor/push-notifications';
import { db } from './database';

import {
    registerScheduledNotifications,
    registerDeliveredNotification
} from './notificationRegistryService';

export async function syncNotificationHistory() {
    if (!Capacitor.isNativePlatform()) return;

    const pending = await LocalNotifications.getPending();

    const delivered =
        await LocalNotifications.getDeliveredNotifications();

    const pendingIds = new Set(
        pending.notifications.map(item => item.id)
    );

    // Recuperar recordatorios anteriores a esta actualización.
    for (const item of pending.notifications) {
        if (isNativeSharedReminder(item)) {
            await registerScheduledNotifications([item]);
            continue;
        }
        const existing = await db.notifications
            .where('nativeId')
            .equals(item.id)
            .first();

        if (!existing && item.schedule?.at) {
            await registerScheduledNotifications([item]);
        }
    }

    // Registrar entregas detectadas en Android.
    const isAndroid = Capacitor.getPlatform() === 'android';
    const excludedIds = new Set();

    if (isAndroid) {
        const visible =
            await PushNotifications.getDeliveredNotifications();

        for (const item of visible.notifications) {
            if (
                item.groupSummary ||
                item.tag?.startsWith('thetime-shared-') ||
                item.tag?.startsWith('FCM-Notification:')
            ) {
                excludedIds.add(Number(item.id));
            }
        }

        // Ocultar únicamente los avisos genéricos incorrectos.
        await db.notifications
            .filter(item =>
                item.type === 'system' &&
                item.status === 'delivered' &&
                !item.sourceId &&
                item.title === 'The Time' &&
                !Object.keys(item.extra || {}).length &&
                (
                    item.body ===
                    'Tienes una nueva actividad en Nuestro espacio.' ||
                    (!item.body && excludedIds.has(Number(item.nativeId)))
                )
            )
            .modify({
                hidden: 1,
                read: 1
            });
    }

    for (const item of delivered.notifications) {
        if (isAndroid) {
            if (excludedIds.has(Number(item.id))) continue;

            const existing = await db.notifications
                .where('nativeId')
                .equals(item.id)
                .first();

            if (!existing) continue;
        }

        await registerDeliveredNotification(item);
    }

    // Identificar recordatorios vencidos.
    const now = new Date();

    const tolerance = 5 * 60 * 1000;

    await db.notifications
        .where('status')
        .equals('scheduled')
        .filter(item => {
            const scheduledTime =
                new Date(item.scheduledAt).getTime();

            if (!Number.isFinite(scheduledTime)) {
                return false;
            }

            const elapsed = now.getTime() - scheduledTime;

            return elapsed >= 0 && (
                !pendingIds.has(item.nativeId) ||
                elapsed >= tolerance
            );
        })
        .modify({
            status: 'unconfirmed'
        });

    await markSharedRemindersUnconfirmed(
        pendingIds
    );
}

export async function initializeNotificationListeners(onAction) {
    if (!Capacitor.isNativePlatform()) {
        return () => { };
    }

    const receivedListener =
        await LocalNotifications.addListener(
            'localNotificationReceived',
            async notification => {
                try {
                    await registerDeliveredNotification(
                        notification
                    );
                } catch (error) {
                    console.error(error);
                }
            }
        );

    const actionListener =
        await LocalNotifications.addListener(
            'localNotificationActionPerformed',
            async action => {
                try {
                    const sharedItem =
                        await registerDeliveredNotification(
                            action.notification
                        );

                    if (isNativeSharedReminder(action.notification)) {
                        if (sharedItem) {
                            await db.sharedNotificationInbox.update(
                                sharedItem.id,
                                {
                                    read: 1,
                                    readAt: new Date().toISOString()
                                }
                            );

                            await onAction?.({
                                ...sharedItem,
                                read: 1
                            });
                        }

                        return;
                    }

                    const item = await db.notifications
                        .where('nativeId')
                        .equals(action.notification.id)
                        .first();

                    if (item) {
                        await db.notifications.update(item.id, {
                            read: 1,
                            readAt: new Date().toISOString()
                        });

                        await onAction?.(item);
                    }
                } catch (error) {
                    console.error(error);
                }
            }
        );
    return async () => {
        await receivedListener.remove();
        await actionListener.remove();
    };
}
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { getProfile } from './profileService';

export async function getNotificationChannel() {
    if (Capacitor.getPlatform() !== 'android') {
        return undefined;
    }

    const profile = await getProfile();

    const sound = profile.notificationSound !== false;
    const vibration = profile.notificationVibration !== false;

    const channelId =
        `thetime_s${Number(sound)}_v${Number(vibration)}_v2`;

    await LocalNotifications.createChannel({
        id: channelId,
        name: `Recordatorios · ${sound ? 'Con sonido' : 'Sin sonido'} · ${vibration ? 'Con vibración' : 'Sin vibración'}`,
        description: 'Recordatorios de The Time',
        importance: sound || vibration ? 4 : 2,
        ...(sound ? {} : { sound: 'silent' }),
        vibration,
        visibility: 0
    });

    return channelId;
}
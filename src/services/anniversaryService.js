import {
    scheduleSpecialDateNotifications,
    cancelSpecialDateNotifications
} from './specialDateNotificationService';

export async function syncAnniversaryNotifications(profile) {
    if (
        !profile?.hasSpecialPerson ||
        !profile?.specialSectionEnabled ||
        !profile?.anniversaryDate
    ) {
        await cancelSpecialDateNotifications('anniversary');
        return;
    }

    await scheduleSpecialDateNotifications({
        id: 'anniversary',
        title: '¡Feliz aniversario! ❤️',
        date: profile.anniversaryDate,
        description: `Hoy celebras otro año de historia con ${profile.specialPersonName}. ¡Disfruten su día especial!`,
        annual: true,
        reminderEnabled: true,
        reminderTime: '09:00',
        reminderDays: [0]
    });
}
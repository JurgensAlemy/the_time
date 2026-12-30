import { db } from './database';

import {
    scheduleSpecialDateNotifications,
    cancelSpecialDateNotifications
} from './specialDateNotificationService';

export { calculateNextDate } from './specialDateUtils';

export async function getSpecialDates() {
    return db.specialDates.toArray();
}

export async function createSpecialDate(data) {
    const now = new Date().toISOString();

    const id = await db.specialDates.add({
        ...data,
        createdAt: now,
        updatedAt: now
    });

    const savedDate = await db.specialDates.get(id);

    try {
        await scheduleSpecialDateNotifications(savedDate);
    } catch (error) {
        console.error(
            'Error al programar fecha especial:',
            error
        );
    }

    return id;
}

export async function updateSpecialDate(id, data) {
    const result = await db.specialDates.update(
        Number(id),
        {
            ...data,
            updatedAt: new Date().toISOString()
        }
    );

    const updatedDate = await db.specialDates.get(
        Number(id)
    );

    if (updatedDate) {
        try {
            await scheduleSpecialDateNotifications(
                updatedDate
            );
        } catch (error) {
            console.error(
                'Error al actualizar recordatorios:',
                error
            );
        }
    }

    return result;
}

export async function deleteSpecialDate(id) {
    await cancelSpecialDateNotifications(id);

    return db.specialDates.delete(Number(id));
}

export async function syncAllSpecialDateNotifications(enabled = true) {
    const dates = await getSpecialDates();

    for (const item of dates) {
        try {
            if (enabled) {
                await scheduleSpecialDateNotifications(item);
            } else {
                await cancelSpecialDateNotifications(item.id);
            }
        } catch (error) {
            console.error(
                `Error al sincronizar la fecha ${item.id}:`,
                error
            );
        }
    }
}
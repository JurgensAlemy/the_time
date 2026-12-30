import { db } from './database';

import {
    scheduleLetterNotification,
    cancelLetterNotifications
} from './letterNotificationService';

export async function getLetters() {
    return await db.letters
        .orderBy('createdAt')
        .reverse()
        .toArray();
}

export async function getLetterById(id) {
    return await db.letters.get(Number(id));
}

export async function createLetter(data) {
    const now = new Date().toISOString();

    const id = await db.letters.add({
        ...data,
        status: 'sealed',
        openedAt: null,
        createdAt: now,
        updatedAt: now
    });

    const letter = await getLetterById(id);

    try {
        await scheduleLetterNotification(letter);
    } catch (error) {
        console.error(
            'Error al programar aviso de carta:',
            error
        );
    }

    return id;
}

export async function updateLetter(id, data) {
    const result = await db.letters.update(Number(id), {
        ...data,
        updatedAt: new Date().toISOString()
    });

    const letter = await getLetterById(id);

    if (letter) {
        try {
            await scheduleLetterNotification(letter);
        } catch (error) {
            console.error(
                'Error al actualizar aviso de carta:',
                error
            );
        }
    }

    return result;
}

export async function deleteLetter(id) {
    await cancelLetterNotifications(id);

    return await db.letters.delete(Number(id));
}

export function canOpenLetter(letter) {
    if (!letter.openDate) return true;

    const now = new Date();

    const today = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0')
    ].join('-');

    return letter.openDate <= today;
}

export async function openLetter(id) {
    const letter = await getLetterById(id);

    if (!letter) {
        throw new Error('No se encontró la carta.');
    }

    if (letter.status === 'opened') {
        return letter;
    }

    if (!canOpenLetter(letter)) {
        throw new Error(
            'Todavía no ha llegado el día de abrir esta carta.'
        );
    }

    const now = new Date().toISOString();

    await db.letters.update(Number(id), {
        status: 'opened',
        openedAt: now,
        updatedAt: now
    });

    try {
        await cancelLetterNotifications(id);
    } catch (error) {
        console.error(
            'Error al cancelar aviso de carta:',
            error
        );
    }

    return await getLetterById(id);
}

export async function syncAllLetterNotifications(
    enabled = true
) {
    const letters = await getLetters();

    for (const letter of letters) {
        try {
            if (enabled) {
                await scheduleLetterNotification(letter);
            } else {
                await cancelLetterNotifications(letter.id);
            }
        } catch (error) {
            console.error(
                `Error al sincronizar carta ${letter.id}:`,
                error
            );
        }
    }
}
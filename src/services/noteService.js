import { db } from './database';
import { Capacitor } from '@capacitor/core';

import {
    scheduleNoteNotification,
    cancelNoteNotifications
} from './noteNotificationService';

async function syncNoteReminder(note) {
    let reminderStatus = 'disabled';
    let reminderError = '';

    try {
        await scheduleNoteNotification(note);

        if (note.reminderEnabled) {
            const scheduledDate = new Date(
                `${note.reminderDate}T${note.reminderTime}:00`
            );

            if (Number.isNaN(scheduledDate.getTime())) {
                throw new Error('Fecha de recordatorio inválida.');
            }

            if (scheduledDate.getTime() <= Date.now()) {
                reminderStatus = 'expired';
            } else if (!Capacitor.isNativePlatform()) {
                reminderStatus = 'configured';
            } else {
                reminderStatus = 'scheduled';
            }
        }
    } catch (error) {
        reminderStatus = 'error';
        reminderError = error.message ||
            'No se pudo programar el recordatorio.';

        console.error(reminderError);
    }

    await db.notes.update(Number(note.id), {
        reminderStatus,
        reminderError
    });
}

export async function getNotes() {
    return await db.notes
        .orderBy('updatedAt')
        .reverse()
        .toArray();
}

export async function getNoteById(id) {
    return await db.notes.get(Number(id));
}

export async function createNote(data) {
    const now = new Date().toISOString();

    const id = await db.notes.add({
        ...data,
        pinned: false,
        favorite: false,
        createdAt: now,
        updatedAt: now
    });

    const note = await getNoteById(id);

    await syncNoteReminder(note);

    return id;
}

export async function updateNote(id, data) {
    const previousNote = await getNoteById(id);

    if (!previousNote) {
        throw new Error('No se encontró la nota.');
    }

    const result = await db.notes.update(Number(id), {
        ...data,
        updatedAt: new Date().toISOString()
    });

    const updatedNote = await getNoteById(id);

    const reminderChanged = [
        'reminderEnabled',
        'reminderDate',
        'reminderTime',
        'title'
    ].some(field =>
        previousNote[field] !== updatedNote[field]
    );

    if (
        reminderChanged ||
        (
            updatedNote.reminderEnabled &&
            updatedNote.reminderStatus !== 'scheduled'
        )
    ) {
        await syncNoteReminder(updatedNote);
    }

    return result;
}

export async function deleteNote(id) {
    await cancelNoteNotifications(id);

    return await db.notes.delete(Number(id));
}

export async function toggleNotePinned(id) {
    const note = await getNoteById(id);

    if (!note) {
        throw new Error('No se encontró la nota.');
    }

    return await updateNote(id, {
        pinned: !note.pinned
    });
}

export async function toggleNoteFavorite(id) {
    const note = await getNoteById(id);

    if (!note) {
        throw new Error('No se encontró la nota.');
    }

    return await updateNote(id, {
        favorite: !note.favorite
    });
}
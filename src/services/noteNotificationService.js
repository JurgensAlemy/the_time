import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { requestNotificationPermissions } from './notificationService';
import {
  scheduleTrackedNotifications,
  cancelTrackedNotifications
} from './notificationGateway';

export async function cancelNoteNotifications(noteId) {
  if (!Capacitor.isNativePlatform()) return;

  const pending = await LocalNotifications.getPending();

  const notifications = pending.notifications
    .filter(notification =>
      notification.extra?.type === 'note' &&
      String(notification.extra?.noteId) === String(noteId)
    )
    .map(notification => ({
      id: notification.id
    }));

  if (notifications.length > 0) {
    await cancelTrackedNotifications(notifications);
  }
}

export async function scheduleNoteNotification(note) {
  if (!Capacitor.isNativePlatform()) return;

  await cancelNoteNotifications(note.id);

  if (
    !note.reminderEnabled ||
    !note.reminderDate ||
    !note.reminderTime
  ) {
    return;
  }

  const reminderDate = new Date(
    `${note.reminderDate}T${note.reminderTime}:00`
  );

  if (Number.isNaN(reminderDate.getTime())) {
    throw new Error('Fecha de recordatorio inválida.');
  }

  if (reminderDate.getTime() <= Date.now()) return;

  const granted = await requestNotificationPermissions();

  if (!granted) {
    throw new Error('Permiso de notificaciones no concedido.');
  }

  const pending = await LocalNotifications.getPending();

  const usedIds = new Set(
    pending.notifications.map(item => item.id)
  );

  usedIds.add(999999);

  let notificationId;

  do {
    notificationId =
      Math.floor(Math.random() * 2147483646) + 1;
  } while (usedIds.has(notificationId));

  await scheduleTrackedNotifications([
    {
      id: notificationId,
      title: 'Recordatorio de nota 📝',
      body: `No olvides revisar: ${note.title}`,
      schedule: {
        at: reminderDate,
        allowWhileIdle: true
      },
      extra: {
        type: 'note',
        noteId: String(note.id)
      }
    }
  ]);
}
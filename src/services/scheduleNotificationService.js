import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

import { db } from './database';
import { getProfile } from './profileService';
import {
  requestNotificationPermissions
} from './notificationService';

import { formatScheduleTime } from './scheduleService';

import {
  scheduleTrackedNotifications,
  cancelTrackedNotifications
} from './notificationGateway';

const NOTIFICATION_TYPE = 'universitySchedule';

export async function cancelScheduleNotifications(scheduleId) {
  if (!Capacitor.isNativePlatform()) return;

  const pending = await LocalNotifications.getPending();

  const notifications = pending.notifications
    .filter(item =>
      item.extra?.type === NOTIFICATION_TYPE &&
      String(item.extra?.scheduleId) === String(scheduleId)
    )
    .map(item => ({ id: item.id }));

  if (notifications.length > 0) {
    await cancelTrackedNotifications(notifications);
  }
}

export async function cancelAllScheduleNotifications() {
  if (!Capacitor.isNativePlatform()) return;

  const pending = await LocalNotifications.getPending();

  const notifications = pending.notifications
    .filter(item =>
      item.extra?.type === NOTIFICATION_TYPE
    )
    .map(item => ({ id: item.id }));

  if (notifications.length > 0) {
    await cancelTrackedNotifications(notifications);
  }
}

export function calculateScheduleReminders(
  schedule,
  cycle,
  now = new Date()
) {
  if (
    !cycle?.active ||
    cycle.archivedAt ||
    !schedule.reminderEnabled ||
    !schedule.reminders?.length
  ) {
    return [];
  }

  const startDate = new Date(
    `${cycle.startDate}T00:00:00`
  );

  const endDate = new Date(
    `${cycle.endDate}T23:59:59`
  );

  const [hours, minutes] =
    schedule.startTime.split(':').map(Number);

  const current = new Date(now);
  current.setHours(0, 0, 0, 0);

  if (current < startDate) {
    current.setTime(startDate.getTime());
  }

  const difference =
    (Number(schedule.day) - current.getDay() + 7) % 7;

  current.setDate(current.getDate() + difference);

  const results = [];

  while (current <= endDate) {
    const classDate = new Date(current);

    classDate.setHours(hours, minutes, 0, 0);

    for (const offset of new Set(schedule.reminders)) {
      const value = Number(offset);

      if (!Number.isFinite(value) || value < 0) {
        continue;
      }

      const reminderDate = new Date(
        classDate.getTime() - value * 60000
      );

      if (reminderDate > now) {
        results.push({
          classDate: new Date(classDate),
          reminderDate,
          offset: value
        });
      }
    }

    current.setDate(current.getDate() + 7);
  }

  return results.sort(
    (a, b) => a.reminderDate - b.reminderDate
  );
}

async function canScheduleClass(scheduleId) {
  const schedule = await db.schedules.get(
    Number(scheduleId)
  );

  if (
    !schedule ||
    !schedule.reminderEnabled ||
    !schedule.reminders?.length
  ) {
    return false;
  }

  const cycle = await db.cycles.get(
    Number(schedule.cycleId)
  );

  if (!cycle || !cycle.active || cycle.archivedAt) {
    return false;
  }

  const profile = await getProfile();

  return Boolean(profile.studiesEnabled);
}

export async function scheduleClassNotifications(schedule) {
  await cancelScheduleNotifications(schedule.id);

  const current = await db.schedules.get(
    Number(schedule.id)
  );

  if (!current) {
    return { status: 'inactive', count: 0 };
  }

  schedule = current;

  const currentCycle = await db.cycles.get(
    Number(schedule.cycleId)
  );

  if (!currentCycle || currentCycle.archivedAt) {
    return { status: 'inactive', count: 0 };
  }

  const profile = await getProfile();

  if (!profile.studiesEnabled) {
    return { status: 'suspended', count: 0 };
  }

  if (!schedule.reminderEnabled) {
    return { status: 'disabled', count: 0 };
  }

  if (!Capacitor.isNativePlatform()) {
    return { status: 'configured', count: 0 };
  }

  const cycle = currentCycle;

  if (!cycle?.active) {
    return { status: 'inactive', count: 0 };
  }

  const reminders = calculateScheduleReminders(
    schedule,
    cycle
  );

  if (reminders.length === 0) {
    return { status: 'expired', count: 0 };
  }

  const granted = await requestNotificationPermissions();

  if (!granted) {
    throw new Error(
      'No tienes permisos de notificaciones.'
    );
  }

  const pending = await LocalNotifications.getPending();

  const usedIds = new Set(
    pending.notifications.map(item => item.id)
  );

  usedIds.add(999999);

  function generateId() {
    let id;

    do {
      id = Math.floor(
        Math.random() * 2000000000
      ) + 1;
    } while (usedIds.has(id));

    usedIds.add(id);

    return id;
  }

  const notifications = reminders.map(item => ({
    id: generateId(),

    title: `Clase de ${schedule.course}`,

    body:
      `Tu clase comienza en ${item.offset} minutos. ` +
      `Hora: ${formatScheduleTime(schedule.startTime)}.` +
      (schedule.room ? ` Lugar: ${schedule.room}.` : ''),

    schedule: {
      at: item.reminderDate,
      allowWhileIdle: true
    },

    extra: {
      type: NOTIFICATION_TYPE,
      scheduleId: String(schedule.id),
      cycleId: String(schedule.cycleId),
      courseId: String(schedule.courseId)
    }
  }));

  if (!(await canScheduleClass(schedule.id))) {
    return {
      status: 'inactive',
      count: 0
    };
  }

  await scheduleTrackedNotifications(notifications);

  if (!(await canScheduleClass(schedule.id))) {
    await cancelTrackedNotifications(
      notifications.map(item => ({
        id: item.id
      }))
    );

    return {
      status: 'inactive',
      count: 0
    };
  }

  return {
    status: 'scheduled',
    count: notifications.length
  };
}

export async function syncAllScheduleNotifications() {
  const schedules = await db.schedules.toArray();

  await cancelAllScheduleNotifications();

  const results = [];

  for (const schedule of schedules) {
    try {
      const result = await scheduleClassNotifications(
        schedule
      );

      await db.schedules.update(schedule.id, {
        reminderStatus: result.status,
        reminderCount: result.count,
        reminderError: ''
      });

      results.push({
        id: schedule.id,
        ...result
      });

    } catch (error) {
      await db.schedules.update(schedule.id, {
        reminderStatus: 'error',
        reminderCount: 0,
        reminderError: error.message
      });

      results.push({
        id: schedule.id,
        status: 'error',
        count: 0
      });
    }
  }

  return results;
}
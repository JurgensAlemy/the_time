
import Dexie from 'dexie';

export const db = new Dexie('TheTimeDB');

db.version(1).stores({
  events: '++id, title, date, time, category, status, createdAt',
  notes: '++id, title, category, createdAt, updatedAt',
  wishes: '++id, title, status, targetDate, createdAt',
  schedules: '++id, course, day, startTime, endTime, cycleId',
  cycles: '++id, name, startDate, endDate, active',
  reminders: '++id, eventId, scheduledAt, status',
  settings: 'key'
});

db.version(2).stores({
  moments: '++id, title, date, createdAt, updatedAt'
});

db.version(3).stores({
  specialDates: '++id, title, date, category, annual, createdAt, updatedAt'
});

db.version(4).stores({
    letters: '++id, title, status, openDate, createdAt, updatedAt'
});

db.version(5).stores({
  courses: '++id, cycleId, name, teacher, createdAt, updatedAt',
  schedules: '++id, course, courseId, day, startTime, endTime, cycleId',
  academicTasks: '++id, cycleId, courseId, title, type, dueDate, status, eventId, createdAt, updatedAt'
});

db.version(6).stores({
    notifications: '++id, &nativeId, type, sourceId, status, read, scheduledAt, createdAt, deliveredAt'
});

db.version(7).stores({
    recurringEvents: '++id, frequency, startDate, endDate, active, createdAt, updatedAt',
    events: '++id, title, date, time, category, status, createdAt, seriesId, occurrenceDate, &[seriesId+occurrenceDate]'
});

db.version(8).stores({
    recurrenceExceptions: '++id, seriesId, occurrenceDate, &[seriesId+occurrenceDate]'
});

db.version(9).stores({
    events: '++id, title, date, time, category, status, createdAt, seriesId, occurrenceDate, &[seriesId+occurrenceDate], archivedAt',

    cycles: '++id, name, startDate, endDate, active, archivedAt'
});

db.version(10).stores({
    sharedMoments: 'id, accountId, coupleId, authorId, date, updatedAt, syncStatus, [accountId+coupleId]',

    sharedOperations: 'id, accountId, coupleId, entityType, entityId, operation, status, createdAt, [accountId+coupleId]',

    sharedCouples: '[accountId+coupleId], accountId, coupleId, status, updatedAt'
});

db.version(11).stores({
    sharedPlans: 'id, accountId, coupleId, kind, updatedAt, [accountId+coupleId+kind]'
});

db.version(12).stores({
    sharedLetters:
        'id, accountId, coupleId, remoteId, localState, [accountId+coupleId]'
});

db.version(13).stores({
    sharedNotificationInbox:
        'id, accountId, coupleId, remoteId, createdAt, [accountId+coupleId]',

    sharedNotificationScopes:
        'accountId'
});

export default db;



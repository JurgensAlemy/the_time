import { db } from './database';
import {
  cancelEventNotifications
} from './notificationService';

// Obtener todos los ciclos
export async function getCycles() {
  return await db.cycles
    .orderBy('startDate')
    .reverse()
    .filter(cycle => !cycle.archivedAt)
    .toArray();
}

// Obtener un ciclo por ID
export async function getCycleById(id) {
  return await db.cycles.get(Number(id));
}

// Obtener el ciclo activo
export async function getActiveCycle() {
  return await db.cycles
    .filter(cycle =>
      cycle.active === true &&
      !cycle.archivedAt
    )
    .first();
}

// Crear un ciclo académico
export async function createCycle(data) {
  const now = new Date().toISOString();

  return await db.transaction('rw', db.cycles, async () => {
    if (data.active) {
      await db.cycles.toCollection().modify({
        active: false
      });
    }

    return await db.cycles.add({
      ...data,
      active: Boolean(data.active),
      createdAt: now,
      updatedAt: now
    });
  });
}

// Actualizar un ciclo
export async function updateCycle(id, data) {
  const cycleId = Number(id);

  return await db.transaction('rw', db.cycles, async () => {
    const cycle = await db.cycles.get(cycleId);

    if (!cycle) {
      throw new Error('No se encontró el ciclo académico.');
    }

    if (cycle.archivedAt) {
      throw new Error(
        'Debes restaurar este ciclo antes de modificarlo o activarlo.'
      );
    }

    if (data.active === true) {
      await db.cycles
        .filter(item => item.id !== cycleId)
        .modify({ active: false });
    }

    return await db.cycles.update(cycleId, {
      ...data,
      updatedAt: new Date().toISOString()
    });
  });
}

// Activar un ciclo académico
export async function activateCycle(id) {
  return await updateCycle(id, {
    active: true
  });
}

// ========================================
// GESTIÓN DE CURSOS
// ========================================

// Obtener todos los cursos
export async function getCourses() {
  return await db.courses.toArray();
}

// Obtener los cursos de un ciclo
export async function getCoursesByCycle(cycleId) {
  return await db.courses
    .where('cycleId')
    .equals(Number(cycleId))
    .toArray();
}

// Obtener un curso por ID
export async function getCourseById(id) {
  return await db.courses.get(Number(id));
}

// Crear un curso
export async function createCourse(data) {
  const cycleId = Number(data.cycleId);
  const now = new Date().toISOString();

  return await db.transaction(
    'rw', db.cycles, db.courses, async () => {

      const cycle = await db.cycles.get(cycleId);

      if (!cycle) {
        throw new Error('El ciclo académico no existe.');
      }

      if (cycle.archivedAt) {
        throw new Error(
          'Debes restaurar el ciclo antes de agregar cursos.'
        );
      }

      const name = String(data.name || '').trim();

      if (!name) {
        throw new Error('Escribe el nombre del curso.');
      }

      const courses = await getCoursesByCycle(cycleId);

      const duplicated = courses.some(course =>
        course.name.trim().toLowerCase() === name.toLowerCase()
      );

      if (duplicated) {
        throw new Error('Este curso ya existe en el ciclo.');
      }

      return await db.courses.add({
        ...data,
        name,
        cycleId,
        createdAt: now,
        updatedAt: now
      });
    }
  );
}

// Actualizar un curso
export async function updateCourse(id, data) {
  const courseId = Number(id);

  return await db.transaction(
    'rw', db.cycles, db.courses, db.schedules, async () => {

      const course = await db.courses.get(courseId);

      if (!course) {
        throw new Error('No se encontró el curso.');
      }

      const cycle = await db.cycles.get(
        Number(course.cycleId)
      );

      if (!cycle || cycle.archivedAt) {
        throw new Error(
          'El ciclo no existe o está archivado. No puedes modificar este curso.'
        );
      }

      const name = String(
        data.name ?? course.name
      ).trim();

      if (!name) {
        throw new Error('Escribe el nombre del curso.');
      }

      const courses = await getCoursesByCycle(course.cycleId);

      const duplicated = courses.some(item =>
        item.id !== courseId &&
        item.name.trim().toLowerCase() === name.toLowerCase()
      );

      if (duplicated) {
        throw new Error('Ya existe un curso con ese nombre.');
      }

      const result = await db.courses.update(courseId, {
        ...data,
        name,
        cycleId: course.cycleId,
        updatedAt: new Date().toISOString()
      });

      await db.schedules
        .where('courseId')
        .equals(courseId)
        .modify({ course: name });

      return result;
    }
  );
}

// ========================================
// GESTIÓN DE HORARIOS
// ========================================

// Obtener todos los horarios
export async function getSchedules() {
  return await db.schedules.toArray();
}

// Obtener horarios de un ciclo
export async function getSchedulesByCycle(cycleId) {
  return await db.schedules
    .where('cycleId')
    .equals(Number(cycleId))
    .toArray();
}

// Obtener horarios de un curso
export async function getSchedulesByCourse(courseId) {
  return await db.schedules
    .where('courseId')
    .equals(Number(courseId))
    .toArray();
}

// Obtener las clases de hoy
export async function getTodayClasses() {
  const cycle = await getActiveCycle();

  if (!cycle) return [];

  const today = new Date();

  const date = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0')
  ].join('-');

  if (date < cycle.startDate || date > cycle.endDate) {
    return [];
  }

  const day = today.getDay();

  const schedules = await getSchedulesByCycle(cycle.id);

  return schedules
    .filter(schedule => Number(schedule.day) === day)
    .sort((a, b) =>
      a.startTime.localeCompare(b.startTime)
    );
}

// Eliminar un ciclo académico
async function deleteLinkedAcademicTasks(field, id) {
  const tasks = await db.academicTasks
    .where(field)
    .equals(id)
    .toArray();

  const eventIds = [];

  for (const task of tasks) {
    if (task.eventId) {
      const event = await db.events.get(task.eventId);

      if (
        event?.source === 'academicTask' &&
        Number(event.academicTaskId) === Number(task.id)
      ) {
        await db.reminders
          .where('eventId')
          .equals(task.eventId)
          .delete();

        await db.events.delete(task.eventId);

        eventIds.push(task.eventId);
      }
    }

    await db.academicTasks.delete(task.id);
  }

  return eventIds;
}

async function cancelDeletedTaskNotifications(eventIds) {
  const results = await Promise.allSettled(
    eventIds.map(id => cancelEventNotifications(id))
  );

  return {
    notificationErrors: results.filter(
      result => result.status === 'rejected'
    ).length
  };
}

// Eliminar un ciclo académico
export async function deleteCycle(id) {
  const cycleId = Number(id);

  const eventIds = await db.transaction(
    'rw',
    db.cycles,
    db.courses,
    db.schedules,
    db.academicTasks,
    db.events,
    db.reminders,
    async () => {
      const cycle = await db.cycles.get(cycleId);

      if (!cycle) {
        throw new Error('No se encontró el ciclo académico.');
      }

      if (cycle.archivedAt) {
        throw new Error(
          'Debes restaurar el ciclo antes de eliminarlo.'
        );
      }

      const linkedEvents = await deleteLinkedAcademicTasks(
        'cycleId',
        cycleId
      );

      await db.schedules
        .where('cycleId')
        .equals(cycleId)
        .delete();

      await db.courses
        .where('cycleId')
        .equals(cycleId)
        .delete();

      await db.cycles.delete(cycleId);

      return linkedEvents;
    }
  );

  return await cancelDeletedTaskNotifications(eventIds);
}

// Eliminar un curso
export async function deleteCourse(id) {
  const courseId = Number(id);

  const eventIds = await db.transaction(
    'rw',
    db.cycles,
    db.courses,
    db.schedules,
    db.academicTasks,
    db.events,
    db.reminders,
    async () => {
      const course = await db.courses.get(courseId);

      if (!course) {
        throw new Error('No se encontró el curso.');
      }

      const cycle = await db.cycles.get(
        Number(course.cycleId)
      );

      if (!cycle || cycle.archivedAt) {
        throw new Error(
          'El ciclo no existe o está archivado. No puedes eliminar este curso.'
        );
      }

      const linkedEvents = await deleteLinkedAcademicTasks(
        'courseId',
        courseId
      );

      await db.schedules
        .where('courseId')
        .equals(courseId)
        .delete();

      await db.courses.delete(courseId);

      return linkedEvents;
    }
  );

  return await cancelDeletedTaskNotifications(eventIds);
}
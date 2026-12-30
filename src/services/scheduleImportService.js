import { db } from './database';
7
const COURSE_COLORS = [
    '#8b7cf6', // Lavanda
    '#60a5fa', // Azul
    '#34d399', // Verde
    '#f472b6', // Rosa
    '#fbbf24', // Dorado
    '#fb923c', // Naranja
    '#2dd4bf', // Turquesa
    '#f87171', // Rojo
    '#a78bfa', // Violeta
    '#38bdf8', // Celeste
    '#a3e635', // Lima
    '#fb7185'  // Coral
];

function getNextCourseColor(courses) {
    const usage = new Map(
        COURSE_COLORS.map(color => [color, 0])
    );

    for (const course of courses) {
        const color = String(course.color || '').toLowerCase();

        if (usage.has(color)) {
            usage.set(color, usage.get(color) + 1);
        }
    }

    return [...COURSE_COLORS].sort(
        (a, b) => usage.get(a) - usage.get(b)
    )[0];
}

const validTime = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateImportedCourses(courses) {
    const errors = [];
    const sessions = [];
    const names = new Set();
    const codes = new Set();

    if (!Array.isArray(courses) || courses.length === 0) {
        return ['No hay cursos para importar.'];
    }

    courses.forEach((course, index) => {
        const name = String(course.name || '').trim();
        const code = String(course.code || '').trim();
        const label = name || `Curso ${index + 1}`;

        if (!name) {
            errors.push(`${label}: falta el nombre.`);
        }

        if (name && names.has(name.toLowerCase())) {
            errors.push(`${label}: curso duplicado.`);
        }

        if (name) names.add(name.toLowerCase());

        if (code && codes.has(code.toUpperCase())) {
            errors.push(`${label}: código duplicado.`);
        }

        if (code) codes.add(code.toUpperCase());

        if (
            course.credits == null ||
            course.credits === '' ||
            !Number.isFinite(Number(course.credits)) ||
            Number(course.credits) < 0
        ) {
            errors.push(`${label}: revisa los créditos.`);
        }

        if (
            course.weeklyHours == null ||
            course.weeklyHours === '' ||
            !Number.isFinite(Number(course.weeklyHours)) ||
            Number(course.weeklyHours) < 0
        ) {
            errors.push(`${label}: revisa las horas semanales.`);
        }

        if (!course.schedules?.length) {
            errors.push(`${label}: no tiene horarios.`);
        }

        (course.schedules || []).forEach((session, i) => {
            const sessionLabel = `${label}, sesión ${i + 1}`;
            const day = Number(session.day);

            if (
                session.day === '' ||
                session.day == null ||
                !Number.isInteger(day) ||
                day < 0 ||
                day > 6
            ) {
                errors.push(`${sessionLabel}: día inválido.`);
                return;
            }

            if (
                !validTime.test(session.startTime || '') ||
                !validTime.test(session.endTime || '')
            ) {
                errors.push(`${sessionLabel}: horario incompleto.`);
                return;
            }

            if (session.endTime <= session.startTime) {
                errors.push(`${sessionLabel}: rango horario inválido.`);
                return;
            }

            sessions.push({
                course: label,
                day,
                startTime: session.startTime,
                endTime: session.endTime
            });
        });
    });

    for (let i = 0; i < sessions.length; i++) {
        for (let j = i + 1; j < sessions.length; j++) {
            const a = sessions[i];
            const b = sessions[j];

            if (
                a.day === b.day &&
                a.startTime < b.endTime &&
                a.endTime > b.startTime
            ) {
                errors.push(
                    `Cruce de horarios: ${a.course} ` +
                    `(${a.startTime} - ${a.endTime}) y ` +
                    `${b.course} ` +
                    `(${b.startTime} - ${b.endTime}).`
                );
            }
        }
    }

    return [...new Set(errors)];
}

export async function inspectImportCycle(cycleId) {
    if (cycleId === 'new') {
        return {
            hasExistingData: false,
            courses: [],
            schedules: [],
            totalCourses: 0,
            totalSchedules: 0
        };
    }

    const id = Number(cycleId);

    return await db.transaction(
        'r',
        db.cycles,
        db.courses,
        db.schedules,
        async () => {
            const cycle = await db.cycles.get(id);

            if (!cycle) {
                throw new Error(
                    'No se encontró el ciclo seleccionado.'
                );
            }

            if (cycle.archivedAt) {
                throw new Error(
                    'Debes restaurar el ciclo académico antes de importar horarios.'
                );
            }

            const courses = await db.courses
                .where('cycleId')
                .equals(id)
                .toArray();

            const schedules = await db.schedules
                .where('cycleId')
                .equals(id)
                .toArray();

            return {
                hasExistingData:
                    courses.length > 0 ||
                    schedules.length > 0,
                courses,
                schedules,
                totalCourses: courses.length,
                totalSchedules: schedules.length
            };
        }
    );
}

export function validateExistingSchedules(
    courses,
    existingData,
    mode = 'merge'
) {
    if (
        !existingData ||
        mode === 'replace' ||
        !existingData.hasExistingData
    ) {
        return [];
    }

    const errors = [];

    function normalize(value) {
        return String(value || '')
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    for (const course of courses) {
        const existingCourse = existingData.courses.find(
            item =>
                normalize(item.name) === normalize(course.name) ||
                (
                    course.code &&
                    item.code &&
                    normalize(item.code) === normalize(course.code)
                )
        );

        for (const session of course.schedules || []) {
            if (
                session.day === '' ||
                session.day == null ||
                !session.startTime ||
                !session.endTime
            ) {
                continue;
            }

            for (const existing of existingData.schedules) {
                if (
                    Number(existing.day) !== Number(session.day)
                ) {
                    continue;
                }

                const sameCourse =
                    existingCourse &&
                    Number(existing.courseId) ===
                    Number(existingCourse.id);

                const exactDuplicate =
                    sameCourse &&
                    existing.startTime === session.startTime &&
                    existing.endTime === session.endTime &&
                    normalize(existing.room) ===
                    normalize(session.room);

                if (exactDuplicate) {
                    continue;
                }

                const overlap =
                    session.startTime < existing.endTime &&
                    session.endTime > existing.startTime;

                if (overlap) {
                    errors.push(
                        `Conflicto con horario existente: ` +
                        `${course.name} ` +
                        `(${session.startTime} - ${session.endTime}) ` +
                        `coincide con ${existing.course} ` +
                        `(${existing.startTime} - ${existing.endTime}).`
                    );
                }
            }
        }
    }

    return [...new Set(errors)];
}

function normalizeImportValue(value) {
    return String(value || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function findMatchingCourse(courses, imported) {
    const matches = courses.filter(course =>
        normalizeImportValue(course.name) ===
        normalizeImportValue(imported.name) ||
        (
            imported.code &&
            course.code &&
            normalizeImportValue(course.code) ===
            normalizeImportValue(imported.code)
        )
    );

    if (matches.length > 1) {
        throw new Error(
            `Existen varios cursos que coinciden con ${imported.name}.`
        );
    }

    return matches[0];
}

function isDuplicateSchedule(existing, imported) {
    return (
        Number(existing.courseId) === Number(imported.courseId) &&
        Number(existing.day) === Number(imported.day) &&
        existing.startTime === imported.startTime &&
        existing.endTime === imported.endTime &&
        normalizeImportValue(existing.room) ===
        normalizeImportValue(imported.room)
    );
}

function getScheduleSnapshot(schedules = []) {
    return JSON.stringify(
        [...schedules].sort(
            (a, b) => Number(a.id) - Number(b.id)
        )
    );
}

export async function importAcademicSchedule({
    courses,
    targetCycleId,
    newCycleData,
    mode = 'merge',
    reminderEnabled = true,
    reminders = [15],
    replaceConfirmed = false,
    expectedSchedules = null
}) {
    const errors = validateImportedCourses(courses);

    if (errors.length > 0) {
        throw new Error(errors.join('\n'));
    }

    if (!['merge', 'replace'].includes(mode)) {
        throw new Error('Método de importación inválido.');
    }

    if (mode === 'replace' && !replaceConfirmed) {
        throw new Error(
            'Debes confirmar el reemplazo de horarios.'
        );
    }

    if (
        reminderEnabled &&
        (
            !Array.isArray(reminders) ||
            reminders.length === 0 ||
            reminders.some(value =>
                !Number.isFinite(Number(value)) ||
                Number(value) < 0
            )
        )
    ) {
        throw new Error('Revisa los recordatorios seleccionados.');
    }

    return await db.transaction(
        'rw',
        db.cycles,
        db.courses,
        db.schedules,
        async () => {
            const now = new Date().toISOString();

            let cycleId;
            let createdCycle = false;

            const summary = {
                createdCourses: 0,
                reusedCourses: 0,
                createdSchedules: 0,
                skippedSchedules: 0,
                removedSchedules: 0,
                removedScheduleIds: [],
                newScheduleIds: []
            };

            // 1. Crear o seleccionar el ciclo académico

            if (targetCycleId === 'new') {
                if (
                    !newCycleData?.name?.trim() ||
                    !newCycleData.startDate ||
                    !newCycleData.endDate ||
                    newCycleData.endDate < newCycleData.startDate
                ) {
                    throw new Error(
                        'Los datos del nuevo ciclo no son válidos.'
                    );
                }

                if (newCycleData.active) {
                    await db.cycles
                        .toCollection()
                        .modify({ active: false });
                }

                cycleId = await db.cycles.add({
                    name: newCycleData.name.trim(),
                    startDate: newCycleData.startDate,
                    endDate: newCycleData.endDate,
                    description: newCycleData.description || '',
                    active: Boolean(newCycleData.active),
                    createdAt: now,
                    updatedAt: now
                });

                createdCycle = true;

            } else {
                cycleId = Number(targetCycleId);

                const cycle = await db.cycles.get(cycleId);

                if (!cycle) {
                    throw new Error(
                        'No se encontró el ciclo seleccionado.'
                    );
                }

                if (cycle.archivedAt) {
                    throw new Error(
                        'Debes restaurar el ciclo académico antes de importar horarios.'
                    );
                }
            }

            // 2. Obtener los datos existentes

            const existingCourses = await db.courses
                .where('cycleId')
                .equals(cycleId)
                .toArray();

            let existingSchedules = await db.schedules
                .where('cycleId')
                .equals(cycleId)
                .toArray();

            // 3. Validar nuevamente los conflictos

            const conflicts = validateExistingSchedules(
                courses,
                {
                    hasExistingData:
                        existingCourses.length > 0 ||
                        existingSchedules.length > 0,
                    courses: existingCourses,
                    schedules: existingSchedules
                },
                mode
            );

            if (conflicts.length > 0) {
                throw new Error(conflicts.join('\n'));
            }

            // 4. Reemplazar únicamente los horarios

            if (mode === 'replace') {
                if (
                    !Array.isArray(expectedSchedules) ||
                    getScheduleSnapshot(existingSchedules) !==
                    getScheduleSnapshot(expectedSchedules)
                ) {
                    throw new Error(
                        'Los horarios existentes han cambiado. ' +
                        'Regresa al paso anterior y revisa nuevamente ' +
                        'la importación antes de reemplazarlos.'
                    );
                }
                summary.removedScheduleIds =
                    existingSchedules.map(item => item.id);

                summary.removedSchedules =
                    existingSchedules.length;

                await db.schedules.bulkDelete(
                    summary.removedScheduleIds
                );

                existingSchedules = [];
            }

            // 5. Registrar los cursos y horarios

            for (const importedCourse of courses) {
                let course = findMatchingCourse(
                    existingCourses,
                    importedCourse
                );

                if (!course) {
                    const courseData = {
                        cycleId,
                        code: String(
                            importedCourse.code || ''
                        ).trim(),
                        name: importedCourse.name.trim(),
                        teacher: String(
                            importedCourse.teacher || ''
                        ).trim(),
                        credits: Number(importedCourse.credits),
                        weeklyHours: Number(
                            importedCourse.weeklyHours
                        ),
                        description: '',
                        color: getNextCourseColor(existingCourses),
                        createdAt: now,
                        updatedAt: now
                    };

                    const courseId = await db.courses.add(
                        courseData
                    );

                    course = {
                        ...courseData,
                        id: courseId
                    };

                    existingCourses.push(course);

                    summary.createdCourses++;

                } else {
                    summary.reusedCourses++;
                }

                // Registrar las sesiones del curso

                for (const session of importedCourse.schedules) {
                    const scheduleData = {
                        cycleId,
                        courseId: course.id,
                        course: course.name,
                        day: Number(session.day),
                        startTime: session.startTime,
                        endTime: session.endTime,
                        section: String(
                            session.section || ''
                        ).trim(),
                        room: String(
                            session.room || ''
                        ).trim(),
                        modality: session.modality || 'presential',
                        classType: session.classType || 'theory',
                        reminderEnabled,
                        reminders: reminderEnabled
                            ? [...new Set(reminders.map(Number))]
                            : [],
                        reminderStatus: reminderEnabled
                            ? 'pending'
                            : 'disabled',
                        reminderCount: 0,
                        reminderError: '',
                        createdAt: now,
                        updatedAt: now
                    };

                    const duplicate = existingSchedules.some(
                        existing => isDuplicateSchedule(
                            existing,
                            scheduleData
                        )
                    );

                    if (duplicate) {
                        summary.skippedSchedules++;
                        continue;
                    }

                    const conflict = existingSchedules.find(
                        existing =>
                            Number(existing.day) === scheduleData.day &&
                            scheduleData.startTime < existing.endTime &&
                            scheduleData.endTime > existing.startTime
                    );

                    if (conflict) {
                        throw new Error(
                            `Conflicto entre ${course.name} ` +
                            `y ${conflict.course}.`
                        );
                    }

                    const scheduleId = await db.schedules.add(
                        scheduleData
                    );

                    existingSchedules.push({
                        ...scheduleData,
                        id: scheduleId
                    });

                    summary.newScheduleIds.push(scheduleId);
                    summary.createdSchedules++;
                }
            }

            return {
                cycleId,
                createdCycle,
                ...summary
            };
        }
    );
}
import { uiT } from './i18n';
import { db } from './database';
import { canOpenLetter } from './letterService';

export const searchCategories = [
    { id: 'all', label: uiT('Todo') },
    { id: 'agenda', label: uiT('Agenda') },
    { id: 'notes', label: uiT('Notas') },
    { id: 'studies', label: uiT('Estudios') },
    { id: 'special', label: uiT('Persona especial') }
];

function normalize(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function getScore(query, title, fields) {
    const normalizedTitle = normalize(title);
    const text = normalize([title, ...fields].join(' '));
    const words = query.split(/\s+/);

    if (!words.every(word => text.includes(word))) {
        return 0;
    }

    if (normalizedTitle === query) return 100;
    if (normalizedTitle.startsWith(query)) return 80;
    if (normalizedTitle.includes(query)) return 60;

    return 30 + words.filter(
        word => normalizedTitle.includes(word)
    ).length * 5;
}

export async function searchGlobal(
    value,
    profile,
    category = 'all'
) {
    const query = normalize(value);

    if (!query) return [];

    const results = [];

    const studiesEnabled = Boolean(profile?.studiesEnabled);

    const specialEnabled = Boolean(
        profile?.specialSectionEnabled
    );

    function includesCategory(group) {
        return category === 'all' || category === group;
    }

    function addResult({
        item,
        group,
        type,
        label,
        title,
        description = '',
        fields = [],
        date = '',
        page,
        locked = false,
        archived = Boolean(item.archivedAt)
    }) {
        const score = getScore(query, title, [
            description,
            label,
            ...fields
        ]);

        if (!score) return;

        results.push({
            key: `${type}-${item.id}`,
            id: item.id,
            group,
            type,
            label,
            title,
            description,
            date,
            page,
            locked,
            archived,
            score
        });
    }

    // AGENDA
    if (includesCategory('agenda')) {
        const events = await db.events.toArray();

        for (const item of events) {
            // Las tareas vinculadas aparecen en Estudios,
            // evitando resultados duplicados.
            if (item.source === 'academicTask') continue;

            addResult({
                item,
                group: 'agenda',
                type: 'event',
                label: uiT('Actividad'),
                title: item.title,
                description: item.description || '',
                fields: [
                    item.location,
                    item.date,
                    item.time,
                    item.status === 'completed'
                        ? 'Completada'
                        : 'Pendiente'
                ],
                date: item.date,
                page: 'calendar'
            });
        }
    }

    // NOTAS
    if (includesCategory('notes')) {
        const notes = await db.notes.toArray();

        for (const item of notes) {
            const checklist = Array.isArray(item.items)
                ? item.items.map(entry =>
                    typeof entry === 'string'
                        ? entry
                        : entry.text || entry.title || ''
                ).join(' ')
                : '';

            addResult({
                item,
                group: 'notes',
                type: 'note',
                label: 'Nota',
                title: item.title,
                description:
                    typeof item.content === 'string'
                        ? item.content
                        : '',
                fields: [item.category, checklist],
                date: item.updatedAt,
                page: 'notes'
            });
        }
    }

    // ESTUDIOS
    if (studiesEnabled && includesCategory('studies')) {
        const [cycles, courses, schedules, tasks] =
            await Promise.all([
                db.cycles.toArray(),
                db.courses.toArray(),
                db.schedules.toArray(),
                db.academicTasks.toArray()
            ]);

        const courseMap = new Map(
            courses.map(course => [course.id, course])
        );

        const archivedCycleIds = new Set(
            cycles
                .filter(cycle => cycle.archivedAt)
                .map(cycle => Number(cycle.id))
        );

        const days = [
            'Domingo', 'Lunes', 'Martes',
            'Miércoles', 'Jueves', 'Viernes', 'Sábado'
        ];

        for (const item of cycles) {
            addResult({
                item,
                group: 'studies',
                type: 'cycle',
                label: uiT('Ciclo académico'),
                title: item.name,
                fields: [item.startDate, item.endDate],
                page: 'university'
            });
        }

        for (const item of courses) {
            addResult({
                item,
                group: 'studies',
                type: 'course',
                archived: archivedCycleIds.has(Number(item.cycleId)),
                label: uiT('Curso'),
                title: item.name,
                description: item.teacher || '',
                fields: [item.code, item.description],
                page: 'university'
            });
        }

        for (const item of schedules) {
            addResult({
                item,
                group: 'studies',
                type: 'schedule',
                archived: archivedCycleIds.has(Number(item.cycleId)),
                label: 'Clase',
                title: item.course,
                description:
                    `${days[Number(item.day)] || ''} · ` +
                    `${item.startTime} - ${item.endTime}`,
                fields: [
                    item.room,
                    item.modality,
                    courseMap.get(item.courseId)?.teacher
                ],
                page: 'university'
            });
        }

        const taskLabels = {
            task: 'Tarea',
            assignment: 'Trabajo',
            project: 'Proyecto',
            exam: 'Examen'
        };

        for (const item of tasks) {
            addResult({
                item,
                group: 'studies',
                type: 'academicTask',
                archived: archivedCycleIds.has(Number(item.cycleId)),
                label: taskLabels[item.type] || 'Actividad académica',
                title: item.title,
                description: item.description || '',
                fields: [
                    courseMap.get(item.courseId)?.name,
                    item.dueDate,
                    item.location
                ],
                date: item.dueDate,
                page: 'university'
            });
        }
    }

    // PERSONA ESPECIAL
    if (specialEnabled && includesCategory('special')) {
        const [moments, wishes, dates, letters] =
            await Promise.all([
                db.moments.toArray(),
                db.wishes.toArray(),
                db.specialDates.toArray(),
                db.letters.toArray()
            ]);

        for (const item of moments) {
            addResult({
                item,
                group: 'special',
                type: 'moment',
                label: 'Momento',
                title: item.title,
                description: item.description || '',
                date: item.date,
                page: 'dalia'
            });
        }

        for (const item of wishes) {
            addResult({
                item,
                group: 'special',
                type: 'wish',
                label: 'Deseo',
                title: item.title,
                description: item.description || '',
                date: item.targetDate,
                page: 'dalia'
            });
        }

        for (const item of dates) {
            addResult({
                item,
                group: 'special',
                type: 'specialDate',
                label: uiT('Fecha especial'),
                title: item.title,
                description: item.description || '',
                date: item.date,
                page: 'dalia'
            });
        }

        for (const item of letters) {
            const locked =
                item.status !== 'opened' &&
                !canOpenLetter(item);

            addResult({
                item,
                group: 'special',
                type: 'letter',
                label: uiT('Carta'),
                title: item.title,
                description: locked
                    ? 'Carta bloqueada'
                    : item.status === 'opened'
                        ? item.content || ''
                        : 'Carta sellada',
                fields: locked
                    ? []
                    : [item.recipient, item.sender],
                date: item.openDate,
                page: 'dalia',
                locked
            });
        }
    }

    return results.sort((a, b) =>
        b.score - a.score ||
        String(a.title).localeCompare(
            String(b.title), 'es'
        )
    );
}
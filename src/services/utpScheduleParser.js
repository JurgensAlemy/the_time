import { readPDF } from './pdfService';
import { createOCRSession, OCR_MODES } from './ocrService';
import { recognizeRegion } from './ocrRegionService';
import { detectNumericRegions } from './numericRegionService';

function reconstructRows(words = []) {
    if (!words.length) return [];

    const heights = words
        .map(word => word.height)
        .filter(height => height > 0)
        .sort((a, b) => a - b);

    const medianHeight =
        heights[Math.floor(heights.length / 2)] || 20;

    const tolerance = medianHeight * 0.55;

    const sortedWords = [...words].sort(
        (a, b) =>
            (a.y + a.height / 2) -
            (b.y + b.height / 2)
    );

    const rows = [];

    for (const word of sortedWords) {
        const centerY = word.y + word.height / 2;

        let row = rows.find(
            item => Math.abs(item.y - centerY) <= tolerance
        );

        if (!row) {
            row = {
                y: centerY,
                words: []
            };

            rows.push(row);
        }

        row.words.push(word);
    }

    return rows
        .sort((a, b) => a.y - b.y)
        .map(row => {
            const orderedWords = row.words.sort(
                (a, b) => a.x - b.x
            );

            return {
                y: row.y,
                words: orderedWords,
                text: orderedWords
                    .map(word => word.text)
                    .join(' ')
            };
        });
}

const HEADER_ALIASES = {
    course: [
        'curso', 'cursos', 'asignatura',
        'asignaturas', 'materia', 'materias',
        'modulo', 'unidad'
    ],
    teacher: [
        'docente', 'profesor', 'profesora',
        'instructor', 'catedratico'
    ],
    schedule: [
        'horario', 'horarios'
    ],
    section: [
        'seccion', 'grupo', 'comision'
    ],
    failed: [
        'veces', 'desaprobado', 'intentos'
    ],
    weeklyHours: [
        'horas', 'duracion'
    ],
    credits: [
        'creditos', 'credito'
    ],
    cycle: [
        'ciclo', 'nivel', 'semestre'
    ],
    location: [
        'ubicacion', 'aula', 'salon',
        'ambiente', 'laboratorio'
    ],
    day: [
        'dia', 'dias'
    ],
    startTime: [
        'inicio', 'entrada'
    ],
    endTime: [
        'fin', 'salida'
    ],
    modality: [
        'modalidad'
    ]
};

function normalizeHeader(text = '') {
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z]/g, '');
}

function detectTableHeaders(words = []) {
    return words.map(word => {
        const normalized = normalizeHeader(word.text);

        const key = Object.keys(HEADER_ALIASES).find(
            key => HEADER_ALIASES[key].includes(normalized)
        );

        if (!key) return null;

        return {
            key,
            text: word.text,
            x: word.x,
            y: word.y,
            width: word.width,
            height: word.height
        };
    })
        .filter(Boolean)
        .sort((a, b) => a.x - b.x);
}

function buildTableColumns(headers = [], pageWidth) {
    if (!headers.length) return [];

    const candidates = headers.filter(
        header => header.key === 'course'
    );

    let bestHeaders = [];
    let bestScore = 0;

    for (const candidate of candidates) {
        const tolerance = candidate.height * 2;

        const nearby = headers.filter(
            header =>
                Math.abs(header.y - candidate.y) <= tolerance
        );

        const uniqueKeys = new Set(
            nearby.map(header => header.key)
        );

        const score = uniqueKeys.size;

        if (score > bestScore) {
            bestScore = score;
            bestHeaders = nearby;
        }
    }

    if (bestScore < 2) return [];

    const grouped = {};

    for (const header of bestHeaders) {
        if (!grouped[header.key]) {
            grouped[header.key] = {
                key: header.key,
                x: header.x,
                right: header.x + header.width,
                y: header.y,
                bottom: header.y + header.height
            };
        } else {
            const current = grouped[header.key];

            current.x = Math.min(current.x, header.x);

            current.right = Math.max(
                current.right,
                header.x + header.width
            );

            current.bottom = Math.max(
                current.bottom,
                header.y + header.height
            );
        }
    }

    const columns = Object.values(grouped).sort(
        (a, b) => a.x - b.x
    );

    return columns.map((column, index) => ({
        ...column,

        startX: index === 0
            ? 0
            : (
                columns[index - 1].right + column.x
            ) / 2,

        endX: index === columns.length - 1
            ? pageWidth
            : (
                column.right + columns[index + 1].x
            ) / 2
    }));
}

function refineColumnBoundaries(words = [], columns = []) {
    const refined = columns.map(column => ({ ...column }));

    const heights = words
        .map(word => word.height)
        .filter(height => height > 0)
        .sort((a, b) => a - b);

    const medianHeight =
        heights[Math.floor(heights.length / 2)] || 20;

    for (let i = 0; i < refined.length - 1; i++) {
        const left = refined[i];
        const right = refined[i + 1];

        if (left.key !== 'course' || right.key !== 'teacher') {
            continue;
        }

        const candidates = words.filter(word =>
            Math.abs(word.x - right.x) <= medianHeight * 1.5
        );

        if (candidates.length < 3) continue;

        const positions = candidates
            .map(word => word.x)
            .sort((a, b) => a - b);

        const detectedStart =
            positions[Math.floor(positions.length / 2)];

        const newBoundary =
            detectedStart - medianHeight * 0.8;

        if (
            newBoundary > left.right &&
            newBoundary < right.endX &&
            newBoundary < detectedStart
        ) {
            console.log('LIMITE DINAMICO AJUSTADO:', {
                previous: left.endX,
                updated: newBoundary,
                detectedStart
            });

            left.endX = newBoundary;
            right.startX = newBoundary;
        }
    }

    return refined;
}


function separateWordsByColumn(words = [], columns = []) {
    const result = {};

    for (const column of columns) {
        result[column.key] = [];
    }

    const rows = reconstructRows(words);

    for (const row of rows) {
        let previousWord = null;
        let previousColumn = null;

        for (const word of row.words) {
            const centerX = word.x + word.width / 2;

            let column = columns.find(
                item =>
                    centerX >= item.startX &&
                    centerX < item.endX
            );

            if (
                previousWord &&
                previousColumn &&
                column &&
                previousColumn.key === 'course' &&
                column.key === 'teacher'
            ) {
                const gap = word.x -
                    (previousWord.x + previousWord.width);

                const averageHeight =
                    (word.height + previousWord.height) / 2;

                const distanceFromBoundary =
                    centerX - previousColumn.endX;

                const isContinuous =
                    gap >= -averageHeight * 0.15 &&
                    gap <= averageHeight * 1.2;

                const isNearBoundary =
                    distanceFromBoundary <= averageHeight * 2;

                if (isContinuous && isNearBoundary) {
                    column = previousColumn;
                }
            }

            if (column) {
                result[column.key].push(word);
            }

            previousWord = word;
            previousColumn = column;
        }
    }

    return result;
}


const COURSE_CODE_PATTERN =
    /^([A-Z0-9][A-Z0-9.-]{1,19})\s*[-–—]\s*/i;

function extractCourseCode(text = '') {
    const match = text.trim().match(COURSE_CODE_PATTERN);

    if (!match || !/\d/.test(match[1])) {
        return '';
    }

    return match[1];
}

async function verifyCourseCodes(
    image,
    courseWords = [],
    session,
    onProgress = () => { }
) {
    const rows = reconstructRows(courseWords);

    const candidates = rows.filter(row =>
        Boolean(extractCourseCode(row.text))
    );

    const normalizeAmbiguousCharacters = (code = '') =>
        code
            .toUpperCase()
            .replace(/[I1L]/g, '1')
            .replace(/[O0]/g, '0')
            .replace(/[S5]/g, '5')
            .replace(/[B8]/g, '8')
            .replace(/[Z2]/g, '2');

    for (let i = 0; i < candidates.length; i++) {
        const row = candidates[i];

        const originalCode = extractCourseCode(row.text);

        const word = row.words.find(
            item => item.text.trim() === originalCode
        );

        if (!word) continue;

        onProgress({
            message: `Verificando códigos: ${i + 1}/${candidates.length}`,
            progress: Math.round(
                ((i + 1) / candidates.length) * 100
            )
        });

        try {
            const result = await recognizeRegion(
                image,
                {
                    x: word.x,
                    y: word.y,
                    width: word.width,
                    height: word.height
                },
                () => { },
                {
                    session,
                    mode: OCR_MODES.WORD,
                    whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-',
                    scale: 3
                }
            );

            const detectedCode = result.text
                .replace(/\s+/g, '')
                .replace(/[-.]+$/, '')
                .trim()
                .toUpperCase();

            const originalConfidence =
                Number(word.confidence) || 0;

            const detectedConfidence =
                Number(result.confidence) || 0;

            const validDetectedCode =
                /^[A-Z0-9][A-Z0-9.-]{1,19}$/.test(
                    detectedCode
                ) && /\d/.test(detectedCode);

            const matches =
                originalCode.toUpperCase() === detectedCode;

            const ambiguousMatch =
                validDetectedCode &&
                !matches &&
                normalizeAmbiguousCharacters(originalCode) ===
                normalizeAmbiguousCharacters(detectedCode);

            const requiresReview =
                originalConfidence < 80 ||
                detectedConfidence < 70 ||
                !matches;

            word.codeVerification = {
                original: originalCode,
                alternative: validDetectedCode
                    ? detectedCode
                    : null,
                originalConfidence,
                detectedConfidence,
                matches,
                ambiguousMatch,
                requiresReview,
                selectedCode: originalCode
            };

            console.log(
                'VERIFICACION INTELIGENTE CODIGO',
                word.codeVerification
            );

        } catch (error) {
            word.codeVerification = {
                original: originalCode,
                alternative: null,
                selectedCode: originalCode,
                requiresReview: true
            };

            console.warn(
                'Error verificando código:',
                error
            );
        }
    }
}

function cleanCourseLines(lines = []) {
    const heights = lines
        .flatMap(line => line.words || [])
        .map(word => word.height)
        .filter(height => height > 0)
        .sort((a, b) => a - b);

    if (!heights.length) return lines;

    const medianHeight =
        heights[Math.floor(heights.length / 2)];

    return lines.filter(line => {
        const words = line.words || [];

        if (words.length !== 1) return true;

        const word = words[0];

        const isSuspicious =
            word.source === 'ocr' &&
            word.height > medianHeight * 2 &&
            word.confidence < 75 &&
            /^[A-Z]{1,4}$/.test(word.text.trim());

        return !isSuspicious;
    });
}

function reconstructCourses(columnContents = {}) {
    const courseLines = cleanCourseLines(
        columnContents.course || []
    );

    columnContents = {
        ...columnContents,
        course: courseLines
    };

    if (!courseLines.length) return [];

    const heights = courseLines
        .flatMap(line => line.words || [])
        .map(word => word.height)
        .filter(height => height > 0)
        .sort((a, b) => a - b);

    const medianHeight =
        heights[Math.floor(heights.length / 2)] || 20;

    const tolerance = medianHeight * 1.2;

    let anchors = courseLines.filter(line =>
        Boolean(extractCourseCode(line.text))
    );

    // Alternativa para documentos sin códigos.
    if (!anchors.length) {
        anchors = courseLines.filter((line, index) => {
            if (index === 0) return true;

            const previous = courseLines[index - 1];

            return line.y - previous.y >
                medianHeight * 1.8;
        });
    }

    return anchors.map((anchor, index) => {
        const startY = anchor.y - tolerance;

        const endY = anchors[index + 1]
            ? anchors[index + 1].y - tolerance
            : Infinity;

        const course = {};

        const codeWord = anchor.words?.find(
            word => word.codeVerification
        );

        course.codeVerification =
            codeWord?.codeVerification || null;

        console.log(
            'DIAGNOSTICO LINEAS CURSO',
            {
                anchor: anchor.text,
                lines: courseLines
                    .filter(line =>
                        line.y >= startY &&
                        line.y < endY
                    )
                    .map(line => ({
                        text: line.text,
                        y: line.y,
                        words: line.words
                    }))
            }
        );

        for (const [key, lines] of Object.entries(columnContents)) {
            course[key] = lines
                .filter(line =>
                    line.y >= startY &&
                    line.y < endY
                )
                .map(line => line.text)
                .join(' ')
                .trim();
        }

        if (course.section && course.schedule) {
            course.schedule =
                `${course.section} - ${course.schedule}`;
        }

        if (
            !course.schedule &&
            course.day &&
            course.startTime &&
            course.endTime
        ) {
            course.schedule = [
                course.section
                    ? `${course.section} -`
                    : '',
                course.day,
                course.startTime,
                'a',
                course.endTime
            ].filter(Boolean).join(' ');
        }

        return course;
    });
}

function extractClassSchedules(rawSchedule) {
    const days = {
        lunes: 1,
        martes: 2,
        miercoles: 3,
        jueves: 4,
        viernes: 5,
        sabado: 6,
        domingo: 0
    };

    const text = (rawSchedule || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\biercoles\b/g, 'miercoles')
        .replace(/\bmi[eé]rcoles\b/g, 'miercoles')
        .replace(/\bvierne[s5]\b/g, 'viernes')
        .replace(/\b([01]\d|2[0-3])([0-5]\d)\b/g, '$1:$2')
        .replace(/\s+/g, ' ')
        .trim();

    const dayPattern =
        /\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/g;

    const matches = [...text.matchAll(dayPattern)];

    const schedules = [];

    for (let i = 0; i < matches.length; i++) {
        const current = matches[i];

        const end = matches[i + 1]?.index ?? text.length;

        const fragment = text.slice(
            current.index + current[0].length,
            end
        );

        const times = [
            ...fragment.matchAll(
                /\b(?:[01]\d|2[0-3]):[0-5]\d\b/g
            )
        ].map(match => match[0]);

        const valid =
            times.length === 2 && times[1] > times[0];

        schedules.push({
            day: days[current[0]],
            dayName: current[0],
            startTime: valid ? times[0] : null,
            endTime: valid ? times[1] : null,
            rawText: fragment.trim(),
            requiresReview: true
        });
    }

    return schedules;
}

function associateClassDetails(rawSchedule, locations = []) {
    const schedules = extractClassSchedules(rawSchedule);

    const sectionMatch = (rawSchedule || '')
        .match(/^\s*(\d{5})\s*-/);

    const section = sectionMatch
        ? sectionMatch[1]
        : null;

    const canAssociateLocations =
        schedules.length > 0 &&
        schedules.length === locations.length;

    return schedules.map((schedule, index) => ({
        ...schedule,
        section,
        room: canAssociateLocations
            ? locations[index]
            : '',
        possibleDuplicate: schedules.some(
            (other, otherIndex) =>
                otherIndex !== index &&
                other.day === schedule.day &&
                other.startTime === schedule.startTime &&
                other.endTime === schedule.endTime &&
                schedule.startTime !== null &&
                schedule.endTime !== null
        ),
        requiresReview: true
    }));
}

function parseAcademicNumber(value) {
    const text = String(value ?? '')
        .trim()
        .replace(',', '.');

    if (!/^\d+(?:\.\d+)?$/.test(text)) {
        return null;
    }

    const number = Number(text);

    return Number.isFinite(number) && number >= 0
        ? number
        : null;
}

function detectInstitution(text = '') {
    const normalized = text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();

    if (
        /UNIVERSIDAD\s+TECNOLOGICA\s+DEL\s+PERU/.test(normalized) ||
        /\bUTP\b/.test(normalized)
    ) {
        return 'utp';
    }

    return 'unknown';
}

function normalizeRoomCode(value, institution = 'unknown') {
    let room = String(value || '')
        .trim()
        .toUpperCase();

    if (institution === 'utp') {
        room = room.replace(
            /^[O0]+([A-Z])-(\d{4})-(\d+)$/,
            '0$1-$2-$3'
        );
    }

    return room;
}

function normalizeCourseData(course, institution = 'unknown') {
    const rawCourse = course.course || '';

    const code = extractCourseCode(rawCourse);

    const name = (code
        ? rawCourse.replace(COURSE_CODE_PATTERN, '')
        : rawCourse
    )
        .replace(/\s+/g, ' ')
        .trim();

    const teacher = (course.teacher || '')
        .replace(/\s+/g, ' ')
        .trim();

    const rawCredits = (course.credits || '').trim();
    const rawHours = (course.weeklyHours || '').trim();

    const credits = parseAcademicNumber(rawCredits);
    const weeklyHours = parseAcademicNumber(rawHours);

    const locations = (course.location || '')
        .replace(/[–—]/g, '-')
        .replace(/\s*-\s*/g, '-')
        .split(/\s+/)
        .map(item => normalizeRoomCode(item, institution))
        .filter(item =>
            /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/i.test(item) &&
            /\d/.test(item)
        );

    console.log('DIAGNOSTICO AULAS', {
        curso: name,
        original: course.location,
        reconocidas: locations,
        descartadas: (course.location || '')
            .split(/\s+/)
            .filter(item =>
                item && !locations.includes(item)
            )
    });

    const schedules = associateClassDetails(
        course.schedule,
        locations
    );

    const detectedSessions = schedules.length;

    const expectedSessions = locations.length;

    const missingSessions = Math.max(
        0,
        expectedSessions - detectedSessions
    );

    const incompleteSessions = schedules.filter(
        schedule =>
            schedule.startTime === null ||
            schedule.endTime === null
    ).length;

    return {
        code,
        codeVerification: course.codeVerification || null,
        name,
        teacher,
        credits,
        weeklyHours,
        academicLevel: course.cycle || '',
        locations,
        rawSchedule: course.schedule || '',
        schedules,
        detectedSessions,
        expectedSessions,
        missingSessions,
        incompleteSessions,
        requiresReview: true
    };
}

function buildImportSummary(courses = []) {
    return {
        totalCourses: courses.length,

        detectedSessions: courses.reduce(
            (total, course) =>
                total + course.detectedSessions, 0
        ),

        incompleteSessions: courses.reduce(
            (total, course) =>
                total + course.incompleteSessions, 0
        ),

        missingSessions: courses.reduce(
            (total, course) =>
                total + course.missingSessions, 0
        ),

        detectedCredits: courses.reduce(
            (total, course) =>
                total + (course.credits ?? 0), 0
        ),

        coursesWithoutCredits: courses.filter(
            course => course.credits === null
        ).length,

        possibleDuplicates: courses.reduce(
            (total, course) =>
                total + course.schedules.filter(
                    schedule => schedule.possibleDuplicate
                ).length, 0
        )
    };
}

export async function analyzeUTPSchedule(
    file,
    onProgress = () => { }
) {
    const document = await readPDF(file, onProgress);

    const pages = [];
    const session = await createOCRSession('spa');

    try {

        for (const page of document.pages) {
            onProgress({
                message: `Reconociendo página ${page.pageNumber}`,
                progress: 0
            });

            const result = await session.recognize(
                page.image,
                progress => {
                    onProgress({
                        message: `Reconociendo texto: ${progress.progress}%`,
                        progress: progress.progress
                    });
                }
            );

            pages.push({
                pageNumber: page.pageNumber,
                text: result.text,
                confidence: result.confidence,
                blocks: result.blocks,
                tsv: result.tsv,
                words: result.words,
                width: page.width,
                height: page.height
            });

            const rows = reconstructRows(result.words);

            console.table(
                rows.map(row => ({
                    y: Math.round(row.y),
                    text: row.text
                }))
            );

            pages[pages.length - 1].rows = rows;
            const headers = detectTableHeaders(result.words);

            pages[pages.length - 1].headers = headers;

            console.log('Dimensiones de la página:', {
                width: page.width,
                height: page.height
            });

            console.log('ENCABEZADOS DETECTADOS:');

            console.table(headers);
            const columns = buildTableColumns(
                headers,
                page.width
            );

            pages[pages.length - 1].columns = columns;

            console.log('COLUMNAS DE LA TABLA:');

            console.table(columns);
            const hasCourseColumn = columns.some(
                column => column.key === 'course'
            );

            const hasScheduleColumn = columns.some(
                column => column.key === 'schedule'
            );

            const hasSeparateSchedule = [
                'day', 'startTime', 'endTime'
            ].every(key =>
                columns.some(column => column.key === key)
            );

            if (
                hasCourseColumn &&
                (hasScheduleColumn || hasSeparateSchedule)
            ) {
                const startY = Math.max(
                    ...columns.map(column => column.bottom)
                ) + 2;

                const footer = rows.find(
                    row =>
                        row.y > startY &&
                        /total\s+de\s+cursos/i.test(row.text)
                );

                const endY = footer
                    ? footer.y - 20
                    : page.height;

                const tableWords = result.words.filter(
                    word => word.y >= startY && word.y < endY
                );

                const scheduleColumn = columns.find(
                    item => item.key === 'schedule'
                );

                const failedColumn = columns.find(
                    item => item.key === 'failed'
                );

                if (scheduleColumn && failedColumn) {
                    const boundary = failedColumn.startX +
                        (failedColumn.endX - failedColumn.startX) * 0.4;

                    scheduleColumn.endX = boundary;
                    failedColumn.startX = boundary;
                }

                console.table(
                    tableWords
                        .filter(word =>
                            word.y >= 1040 && word.y <= 1160
                        )
                        .map(word => ({
                            text: word.text,
                            x: word.x,
                            y: word.y,
                            width: word.width,
                            height: word.height,
                            right: word.x + word.width
                        }))
                );

                const refinedColumns = refineColumnBoundaries(
                    tableWords,
                    columns
                );

                for (let i = 0; i < columns.length; i++) {
                    Object.assign(columns[i], refinedColumns[i]);
                }

                const separated = separateWordsByColumn(
                    tableWords,
                    columns
                );

                await verifyCourseCodes(
                    page.image,
                    separated.course || [],
                    session,
                    onProgress
                );

                const courseColumn = columns.find(
                    column => column.key === 'course'
                );

                const teacherColumn = columns.find(
                    column => column.key === 'teacher'
                );

                if (courseColumn && teacherColumn) {
                    const boundary = courseColumn.endX;

                    const tolerance = Math.max(
                        courseColumn.right - courseColumn.x,
                        teacherColumn.right - teacherColumn.x
                    );

                    console.log('LIMITE CURSO DOCENTE', {
                        course: courseColumn,
                        teacher: teacherColumn,
                        boundary,
                        tolerance
                    });

                    console.log(
                        'PALABRAS LIMITE',
                        tableWords
                            .filter(word =>
                                Math.abs(
                                    word.x + word.width / 2 - boundary
                                ) <= tolerance
                            )
                            .map(word => ({
                                text: word.text,
                                x: Math.round(word.x),
                                y: Math.round(word.y),
                                width: Math.round(word.width),
                                centerX: Math.round(
                                    word.x + word.width / 2
                                ),
                                confidence: Math.round(word.confidence),
                                column:
                                    word.x + word.width / 2 < boundary
                                        ? 'course'
                                        : 'teacher'
                            }))
                    );
                }

                const numericColumns = columns.filter(column =>
                    ['credits', 'weeklyHours'].includes(column.key)
                );

                for (const column of numericColumns) {
                    try {
                        const regions = await detectNumericRegions(
                            page.image,
                            {
                                x: column.startX,
                                y: startY,
                                width: column.endX - column.startX,
                                height: endY - startY
                            }
                        );

                        const numericWords = [];

                        for (let i = 0; i < regions.length; i++) {
                            onProgress({
                                message: `Analizando ${column.key}: ${i + 1}/${regions.length}`,
                                progress: Math.round(
                                    ((i + 1) / regions.length) * 100
                                )
                            });

                            const result = await recognizeRegion(
                                page.image,
                                regions[i],
                                () => { },
                                {
                                    session,
                                    mode: OCR_MODES.LINE,
                                    whitelist: '0123456789.,',
                                    scale: 2
                                }
                            );

                            const text = result.text.trim();

                            if (/^\d+(?:[.,]\d+)?$/.test(text)) {
                                numericWords.push({
                                    text,
                                    confidence: result.confidence,
                                    x: regions[i].x,
                                    y: regions[i].y,
                                    width: regions[i].width,
                                    height: regions[i].height,
                                    source: 'ocr-numeric'
                                });
                            }
                        }

                        console.log(`OCR INDIVIDUAL - ${column.key}`, {
                            detectedRegions: regions.length,
                            recognizedNumbers: numericWords.length,
                            values: numericWords.map(word => word.text),
                            words: numericWords
                        });

                        const originalWords = separated[column.key] || [];

                        if (numericWords.length > originalWords.length) {
                            separated[column.key] = numericWords;
                        }

                    } catch (error) {
                        console.warn(
                            `Error en reconocimiento individual: ${column.key}`,
                            error
                        );
                    }
                }

                const columnContents = {};

                for (const column of columns) {
                    columnContents[column.key] = reconstructRows(
                        separated[column.key]
                    );
                }

                pages[pages.length - 1].columnContents =
                    columnContents;

                const reconstructedCourses =
                    reconstructCourses(columnContents);

                pages[pages.length - 1].courses =
                    reconstructedCourses;

                console.log('CURSOS RECONSTRUIDOS:');

                console.table(reconstructedCourses);

                const institution = detectInstitution(
                    pages.map(page => page.text).join('\n')
                );

                console.log('INSTITUCION DETECTADA:', institution);

                const normalizedCourses =
                    reconstructedCourses.map(course =>
                        normalizeCourseData(course, institution)
                    );

                pages[pages.length - 1].normalizedCourses =
                    normalizedCourses;

                console.log('CURSOS NORMALIZADOS:');

                console.table(normalizedCourses);

                console.log(
                    'DATOS NORMALIZADOS COMPLETOS:',
                    JSON.stringify(normalizedCourses, null, 2)
                );

                console.log('CONTENIDO POR COLUMNAS:');

                console.table(
                    Object.entries(columnContents).map(
                        ([key, lines]) => ({
                            column: key,
                            lines: lines.length,
                            content: lines
                                .map(line => line.text)
                                .join(' | ')
                        })
                    )
                );

                console.log(
                    'COLUMNAS COMPLETAS:',
                    columnContents
                );
            }
        }

        const courses = pages.flatMap(
            page => page.normalizedCourses || []
        );

        const summary = buildImportSummary(courses);

        console.log('RESUMEN DE IMPORTACIÓN:', summary);

        return {
            fileName: document.fileName,
            totalPages: document.totalPages,
            pages,
            courses,
            summary,
            text: pages.map(page => page.text).join('\n\n')
        };

    } finally {
        await session.close();
    }
}
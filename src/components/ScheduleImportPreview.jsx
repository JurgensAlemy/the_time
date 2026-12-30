import {
    BookOpen,
    AlertTriangle,
    Plus,
    Trash2,
    CalendarDays,
    GraduationCap
} from 'lucide-react';

import '../styles/schedule-import.css';
import { useState } from 'react';
import ConfirmDialog from './ConfirmDialog';

const days = [
    { id: 1, name: 'Lunes' },
    { id: 2, name: 'Martes' },
    { id: 3, name: 'Miércoles' },
    { id: 4, name: 'Jueves' },
    { id: 5, name: 'Viernes' },
    { id: 6, name: 'Sábado' },
    { id: 0, name: 'Domingo' }
];

export default function ScheduleImportPreview({
    courses,
    onChange
}) {
    const [activeCourse, setActiveCourse] = useState(0);
    const [courseToRemove, setCourseToRemove] = useState(null);

    function removeCourse() {
        if (courseToRemove === null || courses.length <= 1) {
            return;
        }

        const remainingCourses = courses.filter(
            (_, index) => index !== courseToRemove
        );

        onChange(remainingCourses);

        setActiveCourse(
            Math.min(courseToRemove, remainingCourses.length - 1)
        );

        setCourseToRemove(null);
    }
    function updateCourse(index, field, value) {
        onChange(previous =>
            previous.map((course, i) =>
                i === index
                    ? { ...course, [field]: value }
                    : course
            )
        );
    }

    function confirmCourseCode(index) {
        onChange(previous =>
            previous.map((course, i) =>
                i === index
                    ? {
                        ...course,
                        code: course.code.trim(),
                        codeVerification: {
                            ...course.codeVerification,
                            selectedCode: course.code.trim(),
                            requiresReview: false,
                            manuallyConfirmed: true
                        }
                    }
                    : course
            )
        );
    }

    function updateCourseCode(index, value) {
        onChange(previous =>
            previous.map((course, i) =>
                i === index
                    ? {
                        ...course,
                        code: value,
                        codeVerification: {
                            ...course.codeVerification,
                            selectedCode: value,
                            requiresReview: true,
                            manuallyConfirmed: false
                        }
                    }
                    : course
            )
        );
    }

    function updateSession(courseIndex, sessionIndex, field, value) {
        onChange(previous =>
            previous.map((course, i) =>
                i === courseIndex
                    ? {
                        ...course,
                        schedules: course.schedules.map((session, j) =>
                            j === sessionIndex
                                ? { ...session, [field]: value }
                                : session
                        )
                    }
                    : course
            )
        );
    }

    function addSession(courseIndex) {
        onChange(previous =>
            previous.map((course, i) =>
                i === courseIndex
                    ? {
                        ...course,
                        schedules: [
                            ...(course.schedules || []),
                            {
                                day: '',
                                startTime: '',
                                endTime: '',
                                section: '',
                                room: '',
                                requiresReview: true
                            }
                        ]
                    }
                    : course
            )
        );
    }

    function removeSession(courseIndex, sessionIndex) {
        onChange(previous =>
            previous.map((course, i) => {
                if (i !== courseIndex) return course;

                const schedules = course.schedules.filter(
                    (_, j) => j !== sessionIndex
                );

                return {
                    ...course,
                    schedules,
                    expectedSessions: schedules.length,
                    detectedSessions: schedules.length,
                    missingSessions: 0
                };
            })
        );
    }

    function hasCourseWarning(course) {
        const schedules = course.schedules || [];

        return (
            course.codeVerification?.requiresReview === true ||
            !course.name?.trim() ||
            !course.code?.trim() ||
            !course.teacher?.trim() ||
            course.credits == null ||
            course.weeklyHours == null ||
            schedules.length === 0 ||
            schedules.length < (course.expectedSessions || 0) ||

            schedules.some((session, index) =>
                session.day === '' ||
                session.day == null ||
                !session.startTime ||
                !session.endTime ||
                !session.section ||
                !session.room ||
                session.endTime <= session.startTime ||

                schedules.some((other, i) =>
                    i !== index &&
                    session.day !== '' &&
                    session.day != null &&
                    other.day !== '' &&
                    other.day != null &&
                    Number(other.day) === Number(session.day) &&
                    session.startTime &&
                    session.endTime &&
                    other.startTime &&
                    other.endTime &&
                    session.startTime < other.endTime &&
                    session.endTime > other.startTime
                )
            )
        );
    }

    const totalSessions = courses.reduce(
        (total, course) =>
            total + (course.schedules?.length || 0),
        0
    );

    const totalCredits = courses.reduce(
        (total, course) =>
            total + (Number(course.credits) || 0),
        0
    );

    return (
        <div className="sip-preview">

            <div className="sip-preview-heading">
                <GraduationCap size={28} />

                <div>
                    <h2>Revisa tu horario</h2>
                    <p>
                        Verifica y corrige los datos reconocidos.
                    </p>
                </div>
            </div>

            <div className="sip-stats">
                <div>
                    <strong>{courses.length}</strong>
                    <span>Cursos</span>
                </div>

                <div>
                    <strong>{totalSessions}</strong>
                    <span>Sesiones</span>
                </div>

                <div>
                    <strong>{totalCredits}</strong>
                    <span>Créditos</span>
                </div>
            </div>

            <div className="sip-notice">
                <AlertTriangle size={20} />
                <p>
                    Algunos datos pueden contener errores de
                    reconocimiento. Revísalos antes de importar.
                </p>
            </div>

            <div className="sip-pagination">

                <div className="sip-pagination-heading">
                    <strong>Seleccionar curso</strong>

                    <span>
                        {activeCourse + 1} de {courses.length}
                    </span>
                </div>

                <div className="sip-page-numbers">

                    {courses.map((course, index) => (
                        <button
                            type="button"
                            key={index}
                            className={`sip-page-number ${activeCourse === index
                                ? 'sip-page-active'
                                : ''
                                }`}
                            onClick={() => setActiveCourse(index)}
                            title={course.name}
                            aria-label={`Curso ${index + 1}: ${course.name}${hasCourseWarning(course)
                                ? ', requiere revisión'
                                : ''
                                }`}
                            aria-current={
                                activeCourse === index
                                    ? 'step'
                                    : undefined
                            }
                        >
                            <strong>{index + 1}</strong>

                            {hasCourseWarning(course) && (
                                <AlertTriangle size={13} />
                            )}
                        </button>
                    ))}

                </div>
            </div>

            {courses.map((course, courseIndex) => {

                if (courseIndex !== activeCourse) return null;

                const schedules = course.schedules || [];

                const missing = Math.max(
                    0,
                    (course.expectedSessions || 0) - schedules.length
                );

                return (
                    <article
                        className="sip-course"
                        key={courseIndex}
                    >
                        <div className="sip-course-heading">
                            <BookOpen size={21} />

                            <div style={{ flex: 1 }}>
                                <small>CURSO {courseIndex + 1}</small>
                                <h3>{course.name || 'Sin nombre'}</h3>
                            </div>

                            {courses.length > 1 && (
                                <button
                                    type="button"
                                    className="sip-delete"
                                    aria-label="Quitar curso de la importación"
                                    title="Quitar curso"
                                    onClick={() => setCourseToRemove(courseIndex)}
                                >
                                    <Trash2 size={19} />
                                </button>
                            )}
                        </div>

                        <div className="sip-fields">

                            <div className="sip-code-field">
                                <label>
                                    Código
                                    <input
                                        className={
                                            course.codeVerification?.requiresReview
                                                ? 'sip-code-warning'
                                                : ''
                                        }
                                        value={course.code || ''}
                                        onChange={e =>
                                            updateCourseCode(
                                                courseIndex,
                                                e.target.value
                                            )
                                        }
                                    />
                                </label>

                                {course.codeVerification?.requiresReview && (
                                    <div className="sip-code-review">

                                        <div className="sip-code-review-heading">
                                            <AlertTriangle size={17} />
                                            <strong>Verifica este código</strong>
                                        </div>

                                        <p>
                                            El reconocimiento presenta dudas.
                                            Comprueba el código con tu horario original.
                                        </p>

                                        {course.codeVerification.alternative &&
                                            course.codeVerification.alternative !==
                                            course.codeVerification.original && (
                                                <small>
                                                    Segunda lectura: {
                                                        course.codeVerification.alternative
                                                    }
                                                    {' · Confianza: '}
                                                    {course.codeVerification.detectedConfidence}%
                                                </small>
                                            )}

                                        <button
                                            type="button"
                                            className="sip-code-confirm"
                                            disabled={!course.code?.trim()}
                                            onClick={() =>
                                                confirmCourseCode(courseIndex)
                                            }
                                        >
                                            Confirmar código
                                        </button>

                                    </div>
                                )}

                                {course.codeVerification?.manuallyConfirmed && (
                                    <small className="sip-code-confirmed">
                                        ✓ Código verificado manualmente
                                    </small>
                                )}
                            </div>

                            <label>
                                Nombre del curso
                                <input
                                    value={course.name || ''}
                                    onChange={e =>
                                        updateCourse(
                                            courseIndex,
                                            'name',
                                            e.target.value
                                        )
                                    }
                                />
                            </label>

                            <label>
                                Docente
                                <input
                                    value={course.teacher || ''}
                                    onChange={e =>
                                        updateCourse(
                                            courseIndex,
                                            'teacher',
                                            e.target.value
                                        )
                                    }
                                />
                            </label>

                            <div className="sip-field-grid">

                                <label>
                                    Créditos
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.5"
                                        value={course.credits ?? ''}
                                        onChange={e =>
                                            updateCourse(
                                                courseIndex,
                                                'credits',
                                                e.target.value === ''
                                                    ? null
                                                    : Number(e.target.value)
                                            )
                                        }
                                    />
                                </label>

                                <label>
                                    Horas semanales
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.5"
                                        value={course.weeklyHours ?? ''}
                                        onChange={e =>
                                            updateCourse(
                                                courseIndex,
                                                'weeklyHours',
                                                e.target.value === ''
                                                    ? null
                                                    : Number(e.target.value)
                                            )
                                        }
                                    />
                                </label>

                            </div>
                        </div>

                        <div className="sip-session-heading">
                            <CalendarDays size={19} />
                            <h4>Horarios de clase</h4>
                        </div>

                        {missing > 0 && (
                            <div className="sip-notice">
                                <AlertTriangle size={17} />
                                <p>
                                    Posibles sesiones faltantes: {missing}
                                </p>
                            </div>
                        )}

                        {schedules.map((session, sessionIndex) => {

                            const incomplete =
                                session.day === '' ||
                                session.day == null ||
                                !session.startTime ||
                                !session.endTime;

                            const invalidTime =
                                session.startTime &&
                                session.endTime &&
                                session.endTime <= session.startTime;

                            const overlap = schedules.some(
                                (other, index) =>
                                    index !== sessionIndex &&
                                    session.day !== '' &&
                                    session.day != null &&
                                    other.day !== '' &&
                                    other.day != null &&
                                    Number(other.day) === Number(session.day) &&
                                    session.startTime &&
                                    session.endTime &&
                                    other.startTime &&
                                    other.endTime &&
                                    session.startTime < other.endTime &&
                                    session.endTime > other.startTime
                            );

                            return (
                                <div
                                    className={`sip-session ${incomplete || overlap || invalidTime
                                        ? 'sip-session-warning'
                                        : ''
                                        }`}
                                    key={sessionIndex}
                                >
                                    <div className="sip-session-top">
                                        <strong>
                                            Sesión {sessionIndex + 1}
                                        </strong>

                                        <button
                                            type="button"
                                            className="sip-delete"
                                            aria-label="Eliminar sesión"
                                            onClick={() =>
                                                removeSession(
                                                    courseIndex,
                                                    sessionIndex
                                                )
                                            }
                                        >
                                            <Trash2 size={17} />
                                        </button>
                                    </div>

                                    {incomplete && (
                                        <small className="sip-warning-text">
                                            Horario incompleto
                                        </small>
                                    )}

                                    {invalidTime && (
                                        <small className="sip-warning-text">
                                            La hora final debe ser posterior
                                            a la inicial.
                                        </small>
                                    )}

                                    {overlap && (
                                        <small className="sip-warning-text">
                                            Coincidencia con otra sesión
                                        </small>
                                    )}

                                    <div className="sip-fields">

                                        <label>
                                            Día
                                            <select
                                                value={session.day ?? ''}
                                                onChange={e =>
                                                    updateSession(
                                                        courseIndex,
                                                        sessionIndex,
                                                        'day',
                                                        e.target.value === ''
                                                            ? ''
                                                            : Number(e.target.value)
                                                    )
                                                }
                                            >
                                                <option value="">
                                                    Seleccionar día
                                                </option>

                                                {days.map(day => (
                                                    <option
                                                        key={day.id}
                                                        value={day.id}
                                                    >
                                                        {day.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        <div className="sip-field-grid">

                                            <label>
                                                Hora de inicio
                                                <input
                                                    type="time"
                                                    value={session.startTime || ''}
                                                    onChange={e =>
                                                        updateSession(
                                                            courseIndex,
                                                            sessionIndex,
                                                            'startTime',
                                                            e.target.value
                                                        )
                                                    }
                                                />
                                            </label>

                                            <label>
                                                Hora de fin
                                                <input
                                                    type="time"
                                                    value={session.endTime || ''}
                                                    onChange={e =>
                                                        updateSession(
                                                            courseIndex,
                                                            sessionIndex,
                                                            'endTime',
                                                            e.target.value
                                                        )
                                                    }
                                                />
                                            </label>

                                        </div>

                                        <div className="sip-field-grid">

                                            <label>
                                                Sección
                                                <input
                                                    value={session.section || ''}
                                                    onChange={e =>
                                                        updateSession(
                                                            courseIndex,
                                                            sessionIndex,
                                                            'section',
                                                            e.target.value
                                                        )
                                                    }
                                                />
                                            </label>

                                            <label>
                                                Aula
                                                <input
                                                    value={session.room || ''}
                                                    onChange={e =>
                                                        updateSession(
                                                            courseIndex,
                                                            sessionIndex,
                                                            'room',
                                                            e.target.value
                                                        )
                                                    }
                                                />
                                            </label>

                                        </div>
                                    </div>
                                </div>
                            );
                        })}

                        <button
                            type="button"
                            className="sip-add-session"
                            onClick={() => addSession(courseIndex)}
                        >
                            <Plus size={18} />
                            Agregar horario
                        </button>

                        <details className="sip-raw">
                            <summary>Ver información original OCR</summary>

                            <p>{course.rawSchedule}</p>

                            <p>
                                Aulas detectadas: {
                                    course.locations?.join(', ') || 'Ninguna'
                                }
                            </p>
                        </details>
                    </article>
                );
            })}

            <ConfirmDialog
                open={courseToRemove !== null}
                title="¿Quitar este curso?"
                message="El curso y sus sesiones serán retirados de esta importación. Tus datos guardados no serán eliminados."
                cancelText="Cancelar"
                confirmText="Quitar curso"
                onCancel={() => setCourseToRemove(null)}
                onConfirm={removeCourse}
            >
                <strong>
                    {courses[courseToRemove]?.name}
                </strong>

                <p style={{ marginTop: 8 }}>
                    {courses[courseToRemove]?.schedules?.length || 0}
                    {' sesiones serán retiradas.'}
                </p>
            </ConfirmDialog>

        </div>
    );
}
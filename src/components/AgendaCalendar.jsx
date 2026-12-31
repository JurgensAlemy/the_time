import { uiT, uiFmt, uiLocale, uiLanguage } from "../services/i18n";

import { useState, useEffect, useRef } from 'react';

import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import themePlugin from '@fullcalendar/react/themes/monarch';

import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/monarch/theme.css';
import '@fullcalendar/react/themes/monarch/palettes/purple.css';

import EventDetails from './EventDetails';

import { getActivityStatus } from '../services/statisticsService';

import {
    CalendarDays,
    List,
    Clock,
    CheckCircle2,
    AlertCircle,
    ChevronRight, ChevronLeft, MoreVertical, Pencil, Trash2, RotateCcw
} from 'lucide-react';

import '../styles/calendar.css';

const colors = {
    personal: 'var(--primary)',
    university: '#60a5fa',
    dalia: 'var(--special-accent)',
    work: '#34d399',
    other: '#fbbf24',
};

const activityFilters = [
    {
        value: 'all',
        label: uiT('Todas')
    },
    {
        value: 'pending',
        label: uiT('Pendientes')
    },
    {
        value: 'completed',
        label: uiT('Completadas')
    },
    {
        value: 'overdue',
        label: uiT('Vencidas')
    }
];

export default function AgendaCalendar({
    profile,
    events = [],
    onComplete,
    onEdit,
    onDelete,
    onBulkDelete,
    bulkDeleting = false,
    onReopen,
    onCreate,
    searchTarget,
    onSearchHandled,
    agendaTarget,
    onAgendaTargetHandled,
    agendaView,
    onAgendaViewChange
}) {
    const [selectedDate, setSelectedDate] = useState(null);
    const [page, setPage] = useState(1);
    const [openActions, setOpenActions] = useState(null);
    const [selecting, setSelecting] = useState(false);
    const [selectedIds, setSelectedIds] = useState([]);

    const [activityFilter, setActivityFilter] = useState(
        agendaView?.activityFilter || 'all'
    );

    const [viewMode, setViewMode] = useState(
        agendaView?.viewMode || 'calendar'
    );

    const [dateRange, setDateRange] = useState(
        agendaView?.dateRange || null
    );

    useEffect(() => {
        onAgendaViewChange?.({
            viewMode,
            activityFilter,
            dateRange
        });
    }, [
        viewMode,
        activityFilter,
        dateRange,
        onAgendaViewChange
    ]);

    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => {
            setNow(new Date());
        }, 30000);

        return () => clearInterval(timer);
    }, []);

    const calendarRef = useRef(null);

    useEffect(() => {
        if (!agendaTarget) return;

        setViewMode('list');
        setActivityFilter(agendaTarget.filter || 'all');
        setSelectedDate(null);

        setDateRange(
            agendaTarget.start || agendaTarget.end
                ? {
                    start: agendaTarget.start,
                    end: agendaTarget.end,
                    label: agendaTarget.label
                }
                : null
        );

        onAgendaTargetHandled?.();

    }, [agendaTarget, onAgendaTargetHandled]);

    useEffect(() => {
        if (searchTarget?.type !== 'event') return;

        const event = events.find(
            item => String(item.id) === String(searchTarget.id)
        );

        if (!event) return;

        setViewMode('calendar');
        setActivityFilter('all');
        setDateRange(null);
        setSelectedDate(event.date);

        calendarRef.current?.getApi()?.gotoDate(event.date);

        onSearchHandled?.();

    }, [searchTarget, events, onSearchHandled]);

    const selectedEvents = events
        .filter(event => event.date === selectedDate)
        .sort((a, b) =>
            (a.time || '').localeCompare(b.time || '')
        );

    const periodEvents = events.filter(event => {
        if (dateRange?.start && event.date < dateRange.start) {
            return false;
        }

        if (dateRange?.end && event.date > dateRange.end) {
            return false;
        }

        return true;
    });

    const activityCounts = {
        all: periodEvents.length,

        pending: periodEvents.filter(
            event => getActivityStatus(event, now) === 'pending'
        ).length,

        completed: periodEvents.filter(
            event => getActivityStatus(event, now) === 'completed'
        ).length,

        overdue: periodEvents.filter(
            event => getActivityStatus(event, now) === 'overdue'
        ).length
    };

    const filteredEvents = periodEvents
        .filter(event =>
            activityFilter === 'all' ||
            getActivityStatus(event, now) === activityFilter
        )
        .sort((a, b) => {
            const dateA = `${a.date}T${a.time || '00:00'}`;
            const dateB = `${b.date}T${b.time || '00:00'}`;

            return dateA.localeCompare(dateB);
        });

    const pageCount = Math.max(1, Math.ceil(filteredEvents.length / 10));
    const currentPage = Math.min(page, pageCount);
    const visibleEvents = filteredEvents.slice((currentPage - 1) * 10, currentPage * 10);

    const selectedCount = selectedIds.filter(id => events.some(event => event.id === id)).length;
    const pageSelected = visibleEvents.length > 0 && visibleEvents.every(event => selectedIds.includes(event.id));

    useEffect(() => {
        setSelectedIds(previous => {
            const available = new Set(events.map(event => event.id));
            const next = previous.filter(id => available.has(id));
            return next.length === previous.length ? previous : next;
        });
    }, [events]);

    function toggleSelection(id) {
        if (bulkDeleting) return;
        setSelectedIds(previous => previous.includes(id)
            ? previous.filter(item => item !== id)
            : [...previous, id]);
    }

    function togglePageSelection() {
        if (bulkDeleting) return;
        const ids = visibleEvents.map(event => event.id);
        setSelectedIds(previous => pageSelected
            ? previous.filter(id => !ids.includes(id))
            : [...new Set([...previous, ...ids])]);
    }

    function cancelSelection() {
        setSelecting(false);
        setSelectedIds([]);
    }

    useEffect(() => {
        setPage(1);
        setSelecting(false);
        setSelectedIds([]);
        setOpenActions(null);
    }, [activityFilter, dateRange, viewMode]);

    useEffect(() => {
        setPage(previous => Math.min(previous, pageCount));
    }, [pageCount]);

    useEffect(() => {
        if (openActions === null) return;
        function closeOutside(event) {
            if (!event.target.closest?.('.agenda-quick-actions')) setOpenActions(null);
        }
        function closeEscape(event) {
            if (event.key === 'Escape') setOpenActions(null);
        }
        document.addEventListener('pointerdown', closeOutside);
        document.addEventListener('keydown', closeEscape);
        return () => {
            document.removeEventListener('pointerdown', closeOutside);
            document.removeEventListener('keydown', closeEscape);
        };
    }, [openActions]);

    function changePage(next) {
        setOpenActions(null);
        setPage(next);
    }

    const calendarEvents = events.map(event => ({
        id: String(event.id),
        title: getActivityStatus(event, now) === 'overdue'
            ? `⚠ ${event.title}`
            : event.title,

        start: event.time
            ? `${event.date}T${event.time}`
            : event.date,

        end: event.time && event.endTime
            ? `${event.date}T${event.endTime}`
            : undefined,

        allDay: !event.time,

        backgroundColor: colors[event.category] || colors.other,
        borderColor: colors[event.category] || colors.other,
        textColor: '#111827',

        classNames: [
            `event-${getActivityStatus(event, now)}`
        ],
    }));

    function handleDateClick(info) {
        setSelectedDate(info.dateStr.split('T')[0]);
    }

    function handleEventClick(info) {
        const originalEvent = events.find(
            event => String(event.id) === info.event.id
        );

        if (originalEvent) {
            setSelectedDate(originalEvent.date);
        }
    }

    return (
        <>
            <div className="agenda-view-switch">
                <button
                    type="button"
                    className={viewMode === 'calendar' ? 'active' : ''}
                    onClick={() => setViewMode('calendar')}
                >
                    <CalendarDays size={18} />{uiT("Calendario")}</button>

                <button
                    type="button"
                    className={viewMode === 'list' ? 'active' : ''}
                    onClick={() => setViewMode('list')}
                >
                    <List size={18} />{uiT("Actividades")}</button>
            </div>

            {viewMode === 'calendar' && (
                <div className="agenda-calendar">
                    <FullCalendar
                        ref={calendarRef}
                        plugins={[
                            themePlugin,
                            dayGridPlugin,
                            timeGridPlugin,
                            interactionPlugin
                        ]}
                        initialView="dayGridMonth"
                        initialDate={selectedDate || undefined}
                        firstDay={1}
                        headerToolbar={{
                            left: 'prev,next today',
                            center: 'title',
                            right: 'dayGridMonth,timeGridWeek,timeGridDay'
                        }}
                        locale={uiLanguage()}
                        todayText={uiT("Hoy")}
                        monthText={uiT("Mes")}
                        weekTextLong={uiT("Semana")}
                        weekTextShort={uiT("Sem")}
                        dayText={uiT("Día")}
                        allDayText={uiT("Todo el día")}
                        events={calendarEvents}
                        height="auto"
                        dayMaxEvents={2}
                        nowIndicator={true}
                        editable={false}
                        selectable={false}
                        dateClick={handleDateClick}
                        eventClick={handleEventClick}
                        slotMinTime="00:00:00"
                        slotMaxTime="24:00:00"
                        scrollTime="07:00:00"
                        slotLabelFormat={{
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false
                        }}
                        eventTimeFormat={{
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false
                        }}
                    />
                </div>

            )}

            {viewMode === 'list' && (
                <div className="agenda-activities">

                    <div className="agenda-list-heading">
                        <h3>{uiT("Mis actividades")}</h3>
                        <span>
                            {filteredEvents.length}{uiT(" actividades")}</span>
                        {onBulkDelete && (selecting || filteredEvents.length > 0) && (
                            <button type="button" className="agenda-select-button" disabled={bulkDeleting}
                                onClick={() => {
                                    if (selecting) cancelSelection();
                                    else { setOpenActions(null); setSelecting(true); }
                                }}>
                                {selecting ? uiT('Cancelar') : uiT('Seleccionar')}
                            </button>
                        )}
                    </div>

                    {dateRange && (
                        <div className="agenda-period-info">
                            <span>
                                {dateRange.label || uiT('Periodo seleccionado')}
                            </span>

                            <button
                                type="button"
                                onClick={() => setDateRange(null)}
                            >{uiT("Ver todas las fechas")}</button>
                        </div>
                    )}

                    <div className="agenda-activity-filters">
                        {activityFilters.map(filter => (
                            <button
                                type="button"
                                key={filter.value}
                                className={
                                    activityFilter === filter.value
                                        ? `active ${filter.value}`
                                        : filter.value
                                }
                                onClick={() =>
                                    setActivityFilter(filter.value)
                                }
                            >
                                {filter.label}
                                <span>
                                    {activityCounts[filter.value]}
                                </span>
                            </button>
                        ))}
                    </div>

                    {selecting && (
                        <div className="agenda-selection-bar">
                            <label>
                                <input type="checkbox" checked={pageSelected}
                                    disabled={bulkDeleting || !visibleEvents.length}
                                    onChange={togglePageSelection} />{uiT("Seleccionar página")}</label>
                            <span>{selectedCount}{uiT(" seleccionadas")}</span>
                        </div>
                    )}
                    <div className="agenda-activity-list">
                        {filteredEvents.length === 0 ? (
                            <div className="agenda-list-empty">
                                <CalendarDays size={32} />
                                <h4>{uiT("No hay actividades")}</h4>
                                <p>{uiT("No tienes actividades en este filtro.")}</p>
                            </div>
                        ) : (
                            visibleEvents.map(event => {
                                const status = getActivityStatus(
                                    event,
                                    now
                                );

                                const StatusIcon =
                                    status === 'completed'
                                        ? CheckCircle2
                                        : status === 'overdue'
                                            ? AlertCircle
                                            : Clock;

                                const statusLabel =
                                    status === 'completed'
                                        ? 'Completada'
                                        : status === 'overdue'
                                            ? 'Vencida'
                                            : 'Pendiente';

                                return (
                                    <div className="agenda-action-row" key={event.id}>
                                    <button
                                        type="button"
                                        className={`agenda-list-card ${status} ${selecting && selectedIds.includes(event.id) ? 'agenda-selected' : ''}`}
                                        aria-pressed={selecting ? selectedIds.includes(event.id) : undefined}
                                        disabled={bulkDeleting}
                                        onClick={() => selecting ? toggleSelection(event.id) : setSelectedDate(event.date)}
                                    >
                                        <div className="agenda-list-icon">
                                            <StatusIcon size={22} />
                                        </div>

                                        <div className="agenda-list-content">
                                            <strong>{event.title}</strong>

                                            <span>
                                                {new Date(
                                                    `${event.date}T12:00:00`
                                                ).toLocaleDateString(
                                                    uiLocale(),
                                                    {
                                                        day: 'numeric',
                                                        month: 'short',
                                                        year: 'numeric'
                                                    }
                                                )}
                                                {' · '}
                                                {event.allDay || !event.time
                                                    ? uiT('Todo el día')
                                                    : event.time}
                                            </span>

                                            <span className={`agenda-status ${status}`}>
                                                {statusLabel}
                                            </span>
                                        </div>

                                        {selecting ? (
                                            <span className={`agenda-selection-check ${selectedIds.includes(event.id) ? 'checked' : ''}`} aria-hidden="true">
                                                {selectedIds.includes(event.id) && '✓'}
                                            </span>
                                        ) : <ChevronRight size={18} />}
                                    </button>
                                    {!selecting && <div className="agenda-quick-actions">
                                        <button type="button" className="agenda-more-button"
                                            aria-label={uiFmt("Acciones de {{0}}",(event.title))}
                                            aria-expanded={openActions === event.id}
                                            onClick={() => setOpenActions(openActions === event.id ? null : event.id)}>
                                            <MoreVertical size={20} />
                                        </button>
                                        {openActions === event.id && (
                                            <div className="agenda-action-menu">
                                                {event.status === 'completed' ? (
                                                    onReopen && <button type="button" onClick={() => { setOpenActions(null); onReopen(event.id); }}><RotateCcw size={17} />{uiT(" Reabrir")}</button>
                                                ) : (
                                                    onComplete && <button type="button" onClick={() => { setOpenActions(null); onComplete(event.id); }}><CheckCircle2 size={17} />{uiT(" Completar")}</button>
                                                )}
                                                {onEdit && <button type="button" onClick={() => { setOpenActions(null); onEdit(event); }}><Pencil size={17} />{uiT(" Editar")}</button>}
                                                {onDelete && <button type="button" className="agenda-action-danger" onClick={() => { setOpenActions(null); onDelete(event.id); }}><Trash2 size={17} />{uiT(" Eliminar")}</button>}
                                            </div>
                                        )}
                                    </div>}
                                    </div>
                                );
                            })
                        )}
                    </div>
                    {selecting && (
                        <button type="button" className="agenda-bulk-delete"
                            disabled={!selectedCount || bulkDeleting}
                            onClick={() => onBulkDelete(selectedIds.filter(id => events.some(event => event.id === id)))}>
                            <Trash2 size={18} />
                            {bulkDeleting ? uiT('Eliminando...') : uiFmt("Eliminar ({{0}})",(selectedCount))}
                        </button>
                    )}
                    {filteredEvents.length > 0 && (
                        <div className="agenda-pagination">
                            <span>{(currentPage - 1) * 10 + 1}–{Math.min(currentPage * 10, filteredEvents.length)}{uiT(" de ")}{filteredEvents.length}</span>
                            <div>
                                <button type="button" aria-label={uiT("Página anterior")} disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)}><ChevronLeft size={19} /></button>
                                <span>{currentPage} / {pageCount}</span>
                                <button type="button" aria-label={uiT("Página siguiente")} disabled={currentPage === pageCount} onClick={() => changePage(currentPage + 1)}><ChevronRight size={19} /></button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {selectedDate && (
                <EventDetails
                    profile={profile}
                    date={selectedDate}
                    events={selectedEvents}
                    onClose={() => setSelectedDate(null)}
                    onComplete={onComplete}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onReopen={onReopen}
                    onCreate={onCreate}
                    now={now}
                />
            )}
        </>
    );
}
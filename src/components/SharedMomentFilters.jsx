import { useState } from 'react';

import {
    Search,
    SlidersHorizontal,
    RotateCcw
} from 'lucide-react';

export const DEFAULT_MOMENT_FILTERS = {
    query: '',
    from: '',
    to: '',
    author: 'all',
    order: 'recent'
};

export const DEFAULT_PLAN_FILTERS = {
    ...DEFAULT_MOMENT_FILTERS,
    category: 'all',
    status: 'all'
};

export function filterSharedMoments(
    moments,
    filters,
    accountId
) {
    const normalize = value =>
        String(value ?? '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();

    const query = normalize(filters.query.trim());

    return moments
        .filter(Boolean)
        .filter(moment => {
            const date = moment.date?.slice(0, 10) ?? '';

            const text = normalize(
                `${moment.title} ${moment.description ?? ''}`
            );

            return (
                (!query || text.includes(query)) &&
                (!filters.from || (date && date >= filters.from)) &&
                (!filters.to || (date && date <= filters.to)) &&

                (
                    !filters.category ||
                    filters.category === 'all' ||
                    moment.category === filters.category
                ) &&

                (
                    !filters.status ||
                    filters.status === 'all' ||
                    moment.status === filters.status
                ) &&

                (
                    filters.author === 'all' ||
                    (
                        filters.author === 'mine'
                            ? moment.author_id === accountId
                            : moment.author_id !== accountId
                    )
                )
            );
        })
        .sort((a, b) => {
            if (a.date && !b.date) return -1;
            if (!a.date && b.date) return 1;

            const difference =
                String(b.date ?? '').localeCompare(
                    String(a.date ?? '')
                ) ||
                String(b.created_at ?? '').localeCompare(
                    String(a.created_at ?? '')
                );

            return filters.order === 'recent'
                ? difference
                : -difference;
        });
}

export default function SharedMomentFilters({
    filters,
    onChange,
    count,
    disabled = false,
    singular = 'recuerdo',
    plural = 'recuerdos',
    categoryOptions = [],
    statusOptions = [],
    defaultFilters = DEFAULT_MOMENT_FILTERS
}) {
    const [expanded, setExpanded] = useState(false);

    function update(key, value) {
        onChange(previous => ({
            ...previous,
            [key]: value
        }));
    }

    const hasFilters = Object.keys(defaultFilters)
        .some(key => filters[key] !== defaultFilters[key]);

    return (
        <fieldset
            className="moment-filters"
            disabled={disabled}
        >
            <div className="moment-filter-top">

                <div className="moment-filter-search">
                    <Search size={17} />

                    <input
                        type="search"
                        placeholder={`Buscar ${plural}...`}
                        aria-label={`Buscar ${plural}`}
                        value={filters.query}
                        onChange={event =>
                            update('query', event.target.value)
                        }
                    />
                </div>

                <button
                    type="button"
                    className="moment-filter-toggle"
                    aria-expanded={expanded}
                    onClick={() => setExpanded(value => !value)}
                >
                    <SlidersHorizontal size={17} />
                    Filtros
                </button>

            </div>

            {expanded && (
                <div className="moment-filter-grid">

                    <label>
                        Desde
                        <input
                            type="date"
                            value={filters.from}
                            max={filters.to || undefined}
                            onChange={event =>
                                update('from', event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Hasta
                        <input
                            type="date"
                            value={filters.to}
                            min={filters.from || undefined}
                            onChange={event =>
                                update('to', event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Compartido por

                        <select
                            value={filters.author}
                            onChange={event =>
                                update('author', event.target.value)
                            }
                        >
                            <option value="all">Ambos</option>
                            <option value="mine">Por mí</option>
                            <option value="partner">Mi pareja</option>
                        </select>
                    </label>

                    <label>
                        Ordenar

                        <select
                            value={filters.order}
                            onChange={event =>
                                update('order', event.target.value)
                            }
                        >
                            <option value="recent">Más recientes</option>
                            <option value="oldest">Más antiguos</option>
                        </select>
                    </label>

                    {categoryOptions.length > 0 && (
                        <label>
                            Categoría
                            <select
                                value={filters.category ?? 'all'}
                                onChange={event =>
                                    update('category', event.target.value)
                                }
                            >
                                <option value="all">Todas</option>

                                {categoryOptions.map(category => (
                                    <option
                                        key={category.id}
                                        value={category.id}
                                    >
                                        {category.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}

                    {statusOptions.length > 0 && (
                        <label>
                            Estado
                            <select
                                value={filters.status ?? 'all'}
                                onChange={event =>
                                    update('status', event.target.value)
                                }
                            >
                                <option value="all">Todos</option>

                                {statusOptions.map(status => (
                                    <option
                                        key={status.id}
                                        value={status.id}
                                    >
                                        {status.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}

                </div>
            )}

            <div className="moment-filter-footer">
                <span>
                    {count} {count === 1 ? singular : plural}
                </span>

                {hasFilters && (
                    <button
                        type="button"
                        onClick={() =>
                            onChange({ ...defaultFilters })
                        }
                    >
                        <RotateCcw size={13} />
                        Limpiar filtros
                    </button>
                )}
            </div>
        </fieldset>
    );
}
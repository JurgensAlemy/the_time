import { uiT, uiFmt } from "../services/i18n";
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
                        placeholder={uiFmt("Buscar {{0}}...",(plural))}
                        aria-label={uiFmt("Buscar {{0}}",(plural))}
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
                    <SlidersHorizontal size={17} />{uiT("Filtros")}</button>

            </div>

            {expanded && (
                <div className="moment-filter-grid">

                    <label>{uiT("Desde")}<input
                            type="date"
                            value={filters.from}
                            max={filters.to || undefined}
                            onChange={event =>
                                update('from', event.target.value)
                            }
                        />
                    </label>

                    <label>{uiT("Hasta")}<input
                            type="date"
                            value={filters.to}
                            min={filters.from || undefined}
                            onChange={event =>
                                update('to', event.target.value)
                            }
                        />
                    </label>

                    <label>{uiT("Compartido por")}<select
                            value={filters.author}
                            onChange={event =>
                                update('author', event.target.value)
                            }
                        >
                            <option value="all">{uiT("Ambos")}</option>
                            <option value="mine">{uiT("Por mí")}</option>
                            <option value="partner">{uiT("Mi pareja")}</option>
                        </select>
                    </label>

                    <label>{uiT("Ordenar")}<select
                            value={filters.order}
                            onChange={event =>
                                update('order', event.target.value)
                            }
                        >
                            <option value="recent">{uiT("Más recientes")}</option>
                            <option value="oldest">{uiT("Más antiguos")}</option>
                        </select>
                    </label>

                    {categoryOptions.length > 0 && (
                        <label>{uiT("Categoría")}<select
                                value={filters.category ?? 'all'}
                                onChange={event =>
                                    update('category', event.target.value)
                                }
                            >
                                <option value="all">{uiT("Todas")}</option>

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
                        <label>{uiT("Estado")}<select
                                value={filters.status ?? 'all'}
                                onChange={event =>
                                    update('status', event.target.value)
                                }
                            >
                                <option value="all">{uiT("Todos")}</option>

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
                        <RotateCcw size={13} />{uiT("Limpiar filtros")}</button>
                )}
            </div>
        </fieldset>
    );
}
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
    Search, X, CalendarDays, StickyNote,
    GraduationCap, Heart, ChevronRight,
    SearchX, LockKeyhole, LoaderCircle, Archive
} from 'lucide-react';

import {
    searchGlobal,
    searchCategories
} from '../services/searchService';

import '../styles/global-search.css';

const groups = {
    agenda: {
        label: 'Mi agenda',
        icon: CalendarDays,
        color: 'var(--accent)'
    },
    notes: {
        label: 'Mis notas',
        icon: StickyNote,
        color: '#fbbf24'
    },
    studies: {
        label: 'Mis estudios',
        icon: GraduationCap,
        color: '#60a5fa'
    },
    special: {
        label: 'Persona especial',
        icon: Heart,
        color: 'var(--special-accent)'
    }
};

export default function GlobalSearch({
    profile,
    onSelect,
    query,
    setQuery,
    category,
    setCategory
}) {
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const availableCategories = searchCategories
        .filter(item => {
            if (item.id === 'studies') {
                return profile?.studiesEnabled;
            }

            if (item.id === 'special') {
                return profile?.specialSectionEnabled;
            }

            return true;
        });

    useEffect(() => {
        const isAvailable = availableCategories.some(
            item => item.id === category
        );

        if (!isAvailable) {
            setCategory('all');
        }
    }, [category, profile, setCategory]);

    useEffect(() => {
        let cancelled = false;

        setError('');
        setResults([]);

        if (!query.trim()) {
            setLoading(false);
            return;
        }

        setLoading(true);

        const timer = setTimeout(async () => {
            try {
                const data = await searchGlobal(
                    query,
                    profile,
                    category
                );

                if (!cancelled) {
                    setResults(data);
                }
            } catch (err) {
                if (!cancelled) {
                    setError('No se pudo realizar la búsqueda.');
                    console.error(err);
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }, 250);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [query, category, profile]);

    const groupedResults = Object.entries(groups)
        .map(([id, group]) => ({
            id,
            ...group,
            items: results.filter(item => item.group === id)
        }))
        .filter(group => group.items.length > 0);

    return (
        <motion.section
            className="gs-page"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
        >
            <div className="gs-hero">
                <div className="gs-hero-icon">
                    <Search size={30} />
                </div>

                <span className="gs-eyebrow">
                    TODO EN UN SOLO LUGAR
                </span>

                <h2>Encuentra lo que buscas.</h2>

                <p>
                    Tus actividades, ideas y recuerdos,
                    siempre a tu alcance.
                </p>
            </div>

            <div className="gs-search-box">
                <Search size={22} />

                <input
                    type="search"
                    aria-label="Buscar en The Time"
                    placeholder="¿Qué estás buscando?"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                />

                {query && (
                    <button
                        type="button"
                        aria-label="Limpiar búsqueda"
                        onClick={() => setQuery('')}
                    >
                        <X size={19} />
                    </button>
                )}
            </div>

            <div className="gs-filters">
                {availableCategories.map(item => (
                    <button
                        key={item.id}
                        type="button"
                        aria-pressed={category === item.id}
                        className={
                            category === item.id ? 'active' : ''
                        }
                        onClick={() => setCategory(item.id)}
                    >
                        {item.id === 'special'
                            ? profile.specialPersonName || item.label
                            : item.label}
                    </button>
                ))}
            </div>

            {!query.trim() ? (
                <div className="gs-discover">
                    <h3>Explora tus espacios</h3>

                    <div className="gs-discover-grid">
                        {Object.entries(groups)
                            .filter(([id]) =>
                                availableCategories.some(
                                    item => item.id === id
                                )
                            )
                            .map(([id, group]) => {
                                const Icon = group.icon;

                                return (
                                    <button
                                        key={id}
                                        type="button"
                                        className={
                                            `gs-space ${category === id ? 'selected' : ''
                                            }`
                                        }
                                        style={{ '--group-color': group.color }}
                                        onClick={() => setCategory(id)}
                                    >
                                        <Icon size={25} />

                                        <strong>
                                            {id === 'special'
                                                ? profile.specialPersonName ||
                                                group.label
                                                : group.label}
                                        </strong>

                                        <span>Buscar en este espacio</span>
                                    </button>
                                );
                            })}
                    </div>

                    <p className="gs-private">
                        <LockKeyhole size={14} />
                        Tus búsquedas se realizan en tu dispositivo.
                    </p>
                </div>
            ) : loading ? (
                <div className="gs-empty" role="status">
                    <LoaderCircle
                        size={34}
                        className="gs-spinner"
                    />
                    <h3>Buscando...</h3>
                    <p>Explorando tus espacios.</p>
                </div>
            ) : error ? (
                <div className="gs-empty" role="alert">
                    <SearchX size={38} />
                    <h3>Algo salió mal</h3>
                    <p>{error}</p>
                </div>
            ) : results.length === 0 ? (
                <div className="gs-empty">
                    <SearchX size={38} />
                    <h3>No encontramos resultados</h3>
                    <p>
                        Prueba con otras palabras o cambia el filtro.
                    </p>
                </div>
            ) : (
                <div className="gs-results">
                    <div className="gs-result-count">
                        <strong>Resultados</strong>
                        <span>
                            {results.length} coincidencia(s)
                        </span>
                    </div>

                    {groupedResults.map(group => {
                        const Icon = group.icon;

                        return (
                            <section
                                key={group.id}
                                className="gs-group"
                                style={{
                                    '--group-color': group.color
                                }}
                            >
                                <div className="gs-group-heading">
                                    <Icon size={19} />

                                    <h3>
                                        {group.id === 'special'
                                            ? profile.specialPersonName ||
                                            group.label
                                            : group.label}
                                    </h3>

                                    <span>{group.items.length}</span>
                                </div>

                                {group.items.map(item => (
                                    <motion.button
                                        key={item.key}
                                        type="button"
                                        className="gs-result"
                                        whileTap={{ scale: 0.98 }}
                                        disabled={item.archived}
                                        onClick={() => {
                                            if (!item.archived) {
                                                onSelect?.(item);
                                            }
                                        }}
                                    >
                                        <div className="gs-result-icon">
                                            {item.archived
                                                ? <Archive size={21} />
                                                : item.locked
                                                    ? <LockKeyhole size={21} />
                                                    : <Icon size={21} />}
                                        </div>

                                        <div className="gs-result-content">
                                            <span className="gs-result-type">
                                                {item.label}
                                                {item.archived && ' · Archivado'}
                                            </span>

                                            {item.archived && (
                                                <small>
                                                    Restaura este registro desde Almacenamiento.
                                                </small>
                                            )}

                                            <strong>{item.title}</strong>

                                            {item.description && (
                                                <p>{item.description}</p>
                                            )}

                                            {item.date && (
                                                <small>
                                                    {item.date.slice(0, 10)}
                                                </small>
                                            )}
                                        </div>

                                        <ChevronRight size={19} />
                                    </motion.button>
                                ))}
                            </section>
                        );
                    })}
                </div>
            )}
        </motion.section>
    );
}
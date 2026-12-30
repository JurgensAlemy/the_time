import { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import {
    Heart, CalendarHeart, Gift,
    Camera, Mail, Sparkles, ChevronRight
} from 'lucide-react';

import '../styles/special-person.css';
import SpecialMoments from './SpecialMoments';
import SpecialWishes from './SpecialWishes';
import SpecialDates from './SpecialDates';
import SpecialLetters from './SpecialLetters';
import SharedSpace from './SharedSpace';

function calculateRelationship(date) {
    if (!date) return null;

    const start = new Date(`${date}T00:00:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (isNaN(start.getTime()) || start > today) {
        return null;
    }

    function addMonths(amount) {
        const result = new Date(
            start.getFullYear(),
            start.getMonth() + amount,
            1
        );

        const lastDay = new Date(
            result.getFullYear(),
            result.getMonth() + 1,
            0
        ).getDate();

        result.setDate(Math.min(start.getDate(), lastDay));
        return result;
    }

    function daysBetween(a, b) {
        const utc = d => Date.UTC(
            d.getFullYear(),
            d.getMonth(),
            d.getDate()
        );

        return Math.round((utc(b) - utc(a)) / 86400000);
    }

    let totalMonths =
        (today.getFullYear() - start.getFullYear()) * 12 +
        today.getMonth() - start.getMonth();

    if (addMonths(totalMonths) > today) {
        totalMonths--;
    }

    const years = Math.floor(totalMonths / 12);
    const months = totalMonths % 12;
    const days = daysBetween(addMonths(totalMonths), today);

    let anniversary = addMonths(
        (today.getFullYear() - start.getFullYear()) * 12
    );

    if (anniversary < today) {
        anniversary = addMonths(
            (today.getFullYear() - start.getFullYear() + 1) * 12
        );
    }

    return {
        years,
        months,
        days,
        totalDays: daysBetween(start, today),
        remainingDays: daysBetween(today, anniversary),
        anniversary
    };
}

const spaces = [
    {
        id: 'moments',
        title: 'Nuestros momentos',
        description: 'Recuerdos que merecen quedarse',
        icon: Camera
    },
    {
        id: 'wishes',
        title: 'Nuestros deseos',
        description: 'Sueños y planes por cumplir',
        icon: Gift
    },
    {
        id: 'dates',
        title: 'Fechas especiales',
        description: 'Días que nunca queremos olvidar',
        icon: CalendarHeart
    },
    {
        id: 'letters',
        title: 'Cartas y mensajes',
        description: 'Palabras que nacen del corazón',
        icon: Mail
    }
];

export default function SpecialPerson({
    profile,
    searchTarget,
    onSearchHandled
}) {
    const [activeSpace, setActiveSpace] = useState(null);
    const [spaceMode, setSpaceMode] = useState('personal');
    const [now, setNow] = useState(new Date());

    const [childSearchTarget, setChildSearchTarget] = useState(null);

    const [sharedNotificationTarget, setSharedNotificationTarget] =
        useState(null);

    const handleSharedNotificationHandled = useCallback(
        requestId => {
            setSharedNotificationTarget(current =>
                current?.requestId === requestId
                    ? null
                    : current
            );
        },
        []
    );

    useEffect(() => {
        if (!searchTarget) return;

        if (searchTarget.type === 'jkSpecialNavigation' && searchTarget.page === 'dalia') {
            const mode=searchTarget.mode === 'shared' ? 'shared' : 'personal';
            const space=mode === 'personal' && ['moments','wishes','dates','letters'].includes(searchTarget.space) ? searchTarget.space : null;
            setChildSearchTarget(null);
            setActiveSpace(space);
            setSpaceMode(mode);
            onSearchHandled?.();
            return;
        }

        if (searchTarget.type === 'sharedNotification') {
            setActiveSpace(null);
            setChildSearchTarget(null);
            setSharedNotificationTarget(searchTarget);
            setSpaceMode('shared');

            onSearchHandled?.();

            return;
        }

        const targetSpaces = {
            moment: 'moments',
            wish: 'wishes',
            specialDate: 'dates',
            letter: 'letters'
        };

        const space = targetSpaces[searchTarget.type];

        if (!space) return;

        setSharedNotificationTarget(null);
        setSpaceMode('personal');
        setChildSearchTarget(searchTarget);
        setActiveSpace(space);

        onSearchHandled?.();

    }, [searchTarget, onSearchHandled]);

    useEffect(() => {
        const timer = setInterval(
            () => setNow(new Date()),
            60000
        );

        return () => clearInterval(timer);
    }, []);

    const relationship = calculateRelationship(
        profile.anniversaryDate
    );

    if (activeSpace === 'moments') {
        return (
            <SpecialMoments
                searchTarget={childSearchTarget}
                onSearchHandled={() => setChildSearchTarget(null)}
                onBack={() => {
                    setChildSearchTarget(null);
                    setActiveSpace(null);
                }}
            />
        );
    }

    if (activeSpace === 'wishes') {
        return (
            <SpecialWishes
                searchTarget={childSearchTarget}
                onSearchHandled={() => setChildSearchTarget(null)}
                onBack={() => {
                    setChildSearchTarget(null);
                    setActiveSpace(null);
                }}
            />
        );
    }

    if (activeSpace === 'dates') {
        return (
            <SpecialDates
                profile={profile}
                searchTarget={childSearchTarget}
                onSearchHandled={() => setChildSearchTarget(null)}
                onBack={() => {
                    setChildSearchTarget(null);
                    setActiveSpace(null);
                }}
            />
        );
    }

    if (activeSpace === 'letters') {
        return (
            <SpecialLetters
                profile={profile}
                searchTarget={childSearchTarget}
                onSearchHandled={() => setChildSearchTarget(null)}
                onBack={() => {
                    setChildSearchTarget(null);
                    setActiveSpace(null);
                }}
            />
        );
    }

    return (
        <div
            className="special-person"
            style={{
                '--love-color':
                    profile.specialPersonColor || '#f472b6'
            }}
        >
            <motion.section
                className="love-hero"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
            >
                <div className="love-decoration love-decoration-one" />
                <div className="love-decoration love-decoration-two" />

                <div className="love-heart">
                    <Heart size={38} fill="currentColor" />
                </div>

                <span className="love-label">
                    <Sparkles size={14} />
                    NUESTRO PEQUEÑO UNIVERSO
                </span>

                <h2>{profile.specialPersonName}</h2>

                <p>
                    Hay momentos que el tiempo nunca podrá borrar.
                </p>

                {relationship && (
                    <>
                        <div className="love-counter">
                            {[
                                [relationship.years, 'Años'],
                                [relationship.months, 'Meses'],
                                [relationship.days, 'Días']
                            ].map(([value, label]) => (
                                <div key={label}>
                                    <strong>
                                        {String(value).padStart(2, '0')}
                                    </strong>
                                    <span>{label}</span>
                                </div>
                            ))}
                        </div>

                        <span className="love-total-days">
                            {relationship.totalDays.toLocaleString('es-PE')}
                            {' '}días de nuestra historia
                        </span>
                    </>
                )}
            </motion.section>

            <div className="love-mode-selector">
                <button
                    type="button"
                    className={spaceMode === 'personal' ? 'active' : ''}
                    aria-pressed={spaceMode === 'personal'}
                    onClick={() => {
                        setSharedNotificationTarget(null);
                        setSpaceMode('personal');
                    }}
                >
                    Mi espacio
                </button>

                <button
                    type="button"
                    className={spaceMode === 'shared' ? 'active' : ''}
                    aria-pressed={spaceMode === 'shared'}
                    onClick={() => setSpaceMode('shared')}
                >
                    Nuestro espacio
                </button>
            </div>

            {spaceMode === 'shared' ? (
                <SharedSpace
                    profile={profile}
                    notificationTarget={sharedNotificationTarget}
                    onNotificationHandled={handleSharedNotificationHandled}
                />
            ) : (
                <>
                    {relationship ? (
                        <section className="love-anniversary">
                            <div className="love-space-icon">
                                <CalendarHeart size={26} />
                            </div>

                            <div className="love-anniversary-content">
                                <span>Próximo aniversario</span>

                                <h3>
                                    {relationship.remainingDays === 0
                                        ? '¡Feliz aniversario!'
                                        : `Faltan ${relationship.remainingDays} días`}
                                </h3>

                                <p>
                                    {relationship.anniversary.toLocaleDateString(
                                        'es-PE',
                                        {
                                            day: 'numeric',
                                            month: 'long',
                                            year: 'numeric'
                                        }
                                    )}
                                </p>
                            </div>
                        </section>
                    ) : (
                        <section className="love-anniversary">
                            <CalendarHeart size={28} />

                            <div>
                                <h3>Nuestra historia</h3>
                                <p>
                                    Configura una fecha de aniversario válida
                                    desde los ajustes de tu perfil.
                                </p>
                            </div>
                        </section>
                    )}

                    <div className="love-section-heading">
                        <h3>Nuestros espacios</h3>
                        <p>Pequeños detalles, grandes recuerdos.</p>
                    </div>

                    <div className="love-spaces">
                        {spaces.map(({ id, title, description, icon: Icon }, index) => (
                            <motion.button
                                key={id}
                                className="love-space"
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: index * 0.08 }}
                                whileTap={{ scale: 0.97 }}
                                disabled={!['moments', 'wishes', 'dates', 'letters'].includes(id)}
                                onClick={() => setActiveSpace(id)}
                            >
                                <div className="love-space-icon">
                                    <Icon size={24} />
                                </div>

                                <div className="love-space-content">
                                    <strong>{title}</strong>
                                    <span>{description}</span>
                                    <small>
                                        {id === 'moments'
                                            ? 'Explorar recuerdos'
                                            : id === 'wishes'
                                                ? 'Explorar nuestros sueños'
                                                : id === 'dates'
                                                    ? 'Recordar días especiales'
                                                    : 'Leer nuestras cartas'}
                                    </small>
                                </div>

                                <ChevronRight size={18} />
                            </motion.button>
                        ))}
                    </div>

                    <div className="love-footer">
                        <Heart size={14} />
                        <span>Lo bonito también merece ser recordado.</span>
                    </div>
                </>
            )}
        </div>
    );
}
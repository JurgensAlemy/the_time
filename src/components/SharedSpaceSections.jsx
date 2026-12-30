import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';

import {
    Camera,
    Gift,
    CalendarHeart,
    Mail,
    ChevronRight,
    ArrowLeft
} from 'lucide-react';

import SharedMoments from './SharedMoments';
import SharedPlans from './SharedPlans';
import SharedLetters from './SharedLetters';
import '../styles/shared-space-sections.css';

const sections = [
    {
        id: 'moments',
        title: 'Nuestros momentos',
        description: 'Recuerdos que merecen quedarse',
        icon: Camera,
        color: '#f472b6',
        available: true
    },
    {
        id: 'wishes',
        title: 'Nuestros deseos',
        description: 'Sueños y planes por cumplir',
        icon: Gift,
        color: '#a78bfa',
        available: true
    },
    {
        id: 'dates',
        title: 'Fechas especiales',
        description: 'Días que nunca queremos olvidar',
        icon: CalendarHeart,
        color: '#fbbf24',
        available: true
    },
    {
        id: 'letters',
        title: 'Cartas y mensajes',
        description: 'Palabras que nacen del corazón',
        icon: Mail,
        color: '#fb7185',
        available: true
    }
];

export default function SharedSpaceSections({
    accountId,
    coupleId,
    partnerName,
    ownName = '',
    offline = false,
    readOnly = false,
    renderMoments = null,
    notificationTarget = null,
    onNotificationHandled
}) {
    const [activeSection, setActiveSection] =
        useState(null);

    const [sectionRevision, setSectionRevision] =
        useState('manual');

    const [targetNotice, setTargetNotice] =
        useState('');

    const detailRef = useRef(null);

    const sectionByKind = {
        moment: 'moments',
        wish: 'wishes',
        special_date: 'dates',
        letter: 'letters'
    };

    const targetSection =
        !readOnly &&
            notificationTarget?.accountId === accountId &&
            notificationTarget?.coupleId === coupleId
            ? sectionByKind[notificationTarget.kind]
            : null;

    useEffect(() => {
        if (!notificationTarget) return;

        if (!targetSection) {
            onNotificationHandled?.(
                notificationTarget.requestId
            );
            return;
        }

        setTargetNotice('');
        setSectionRevision(notificationTarget.requestId);
        setActiveSection(targetSection);

    }, [
        notificationTarget,
        targetSection,
        onNotificationHandled
    ]);

    useEffect(() => {
        if (
            !notificationTarget ||
            !targetSection ||
            activeSection !== targetSection ||
            sectionRevision !== notificationTarget.requestId
        ) return;

        const root = detailRef.current;

        if (!root) return;

        let finished = false;

        function locate() {
            if (finished) return;

            const element = Array.from(
                root.querySelectorAll(
                    '[data-shared-entity-id]'
                )
            ).find(node =>
                node.dataset.sharedEntityId ===
                String(notificationTarget.id)
            );

            if (!element) return;

            finished = true;

            observer.disconnect();
            window.clearTimeout(timeout);

            element.scrollIntoView({
                behavior: window.matchMedia(
                    '(prefers-reduced-motion: reduce)'
                ).matches ? 'auto' : 'smooth',
                block: 'center'
            });

            element.classList.add(
                'shared-notification-highlight'
            );

            window.setTimeout(() => {
                element.classList.remove(
                    'shared-notification-highlight'
                );
            }, 3500);

            onNotificationHandled?.(
                notificationTarget.requestId
            );
        }

        const observer = new MutationObserver(locate);

        observer.observe(root, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-shared-entity-id']
        });

        const timeout = window.setTimeout(() => {
            if (finished) return;

            finished = true;
            observer.disconnect();

            setTargetNotice(
                offline
                    ? 'Este contenido todavía no está disponible en tu copia local.'
                    : 'No se encontró este contenido. Puede haberse eliminado o no haberse descargado todavía.'
            );

            onNotificationHandled?.(
                notificationTarget.requestId
            );
        }, 15000);

        locate();

        return () => {
            finished = true;
            observer.disconnect();
            window.clearTimeout(timeout);
        };

    }, [
        notificationTarget,
        targetSection,
        activeSection,
        sectionRevision,
        offline,
        onNotificationHandled
    ]);

    if (activeSection) {
        return (
            <div
                key={sectionRevision}
                ref={detailRef}
                className="shared-sections-detail"
                style={{
                    '--notification-accent':
                        sections.find(item => item.id === activeSection)
                            ?.color || '#f472b6'
                }}
            >

                <button
                    type="button"
                    className="shared-section-back"
                    onClick={() => {
                        if (notificationTarget) {
                            onNotificationHandled?.(
                                notificationTarget.requestId
                            );
                        }

                        setTargetNotice('');
                        setActiveSection(null);
                    }}
                >
                    <ArrowLeft size={17} />
                    Volver a Nuestro espacio
                </button>

                {targetNotice && (
                    <p className="shared-moments-error" role="status">
                        {targetNotice}
                    </p>
                )}

                {activeSection === 'moments' ? (
                    offline ? (
                        renderMoments?.()
                    ) : (
                        <SharedMoments
                            key={`${accountId}:${coupleId}`}
                            accountId={accountId}
                            coupleId={coupleId}
                            partnerName={partnerName}
                        />
                    )
                ) : activeSection === 'letters' ? (
                    <SharedLetters
                        key={`${accountId}:${coupleId}:letters`}
                        accountId={accountId}
                        coupleId={coupleId}
                        partnerName={partnerName}
                        ownName={ownName}
                        readOnly={readOnly}
                    />
                ) : (
                    <SharedPlans
                        key={`${accountId}:${coupleId}:${activeSection}:${offline}`}
                        accountId={accountId}
                        coupleId={coupleId}
                        partnerName={partnerName}
                        kind={
                            activeSection === 'wishes'
                                ? 'wish'
                                : 'special_date'
                        }
                        offline={offline}
                        readOnly={readOnly}
                    />
                )}

            </div>
        );
    }

    return (
        <div className="shared-sections">

            {sections.map((section, index) => {
                const Icon = section.icon;

                return (
                    <motion.button
                        key={section.id}
                        type="button"
                        className="shared-section-card"
                        style={{
                            '--section-color': section.color
                        }}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                            duration: 0.25,
                            delay: index * 0.06
                        }}
                        whileTap={
                            section.available
                                ? { scale: 0.98 }
                                : undefined
                        }
                        disabled={!section.available}
                        onClick={() => {
                            setActiveSection(section.id);
                        }}
                    >
                        <span className="shared-section-icon">
                            <Icon size={25} />
                        </span>

                        <span className="shared-section-content">

                            <strong>{section.title}</strong>

                            <small>
                                {section.description}
                            </small>

                            {!section.available && (
                                <span className="shared-section-pending">
                                    En desarrollo
                                </span>
                            )}

                        </span>

                        <ChevronRight
                            size={18}
                            className="shared-section-arrow"
                        />

                    </motion.button>
                );
            })}

        </div>
    );
}
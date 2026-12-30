import { motion, useReducedMotion } from 'motion/react';

import {
    Heart,
    Sparkles,
    X,
    Music
} from 'lucide-react';

import { useEffect, useRef } from 'react';

import {
    playCelebrationSound
} from '../services/soundService';

import '../styles/couple-celebration.css';

export default function CoupleCelebration({
    ownName,
    ownColor,
    partnerName,
    partnerColor,
    soundEnabled = true,
    vibrationEnabled = true,
    onClose
}) {
    const reducedMotion = useReducedMotion();
    const effectsPlayedRef = useRef(false);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (effectsPlayedRef.current) return;

            effectsPlayedRef.current = true;

            if (soundEnabled) {
                void playCelebrationSound();
            }

            if (
                vibrationEnabled &&
                typeof navigator.vibrate === 'function'
            ) {
                navigator.vibrate([100, 70, 150]);
            }

        }, reducedMotion ? 100 : 1700);

        return () => {
            window.clearTimeout(timer);
        };

    }, [
        soundEnabled,
        vibrationEnabled,
        reducedMotion
    ]);

    const particles = Array.from(
        { length: 36 },
        (_, index) => ({
            id: index,
            left: (index * 37) % 100,
            size: 10 + (index % 5) * 5,
            delay: (index % 9) * 0.25,
            duration: 5 + (index % 4),
            color: index % 2 === 0
                ? ownColor
                : partnerColor
        })
    );

    return (
        <motion.div
            className="cc-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Celebración de vinculación"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
                '--cc-own-color': ownColor,
                '--cc-partner-color': partnerColor
            }}
        >
            <div className="cc-background-glow" />

            {!reducedMotion && (
                <div
                    className="cc-particles"
                    aria-hidden="true"
                >
                    {particles.map(particle => (
                        <motion.div
                            key={particle.id}
                            className="cc-particle"
                            style={{
                                left: `${particle.left}%`,
                                color: particle.color
                            }}
                            initial={{
                                y: '110vh',
                                opacity: 0,
                                rotate: 0
                            }}
                            animate={{
                                y: '-20vh',
                                opacity: [0, 0.8, 0.6, 0],
                                rotate: [0, 30, -30, 0]
                            }}
                            transition={{
                                duration: particle.duration,
                                delay: particle.delay,
                                repeat: Infinity,
                                ease: 'linear'
                            }}
                        >
                            {particle.id % 3 === 0 ? (
                                <Sparkles size={particle.size} />
                            ) : (
                                <Heart
                                    size={particle.size}
                                    fill="currentColor"
                                />
                            )}
                        </motion.div>
                    ))}
                </div>
            )}

            <button
                type="button"
                className="cc-close"
                onClick={onClose}
                aria-label="Cerrar celebración"
            >
                <X size={24} />
            </button>

            <motion.div
                className="cc-content"
                initial={{
                    opacity: 0,
                    scale: reducedMotion ? 1 : 0.92
                }}
                animate={{
                    opacity: 1,
                    scale: 1
                }}
                transition={{ duration: 0.7 }}
            >
                <motion.span
                    className="cc-label"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                >
                    EL COMIENZO DE ALGO ESPECIAL
                </motion.span>

                <div className="cc-stage">

                    <motion.div
                        className="cc-person"
                        initial={{
                            x: reducedMotion ? 0 : -70,
                            opacity: 0
                        }}
                        animate={{
                            x: 0,
                            opacity: 1
                        }}
                        transition={{
                            duration: reducedMotion ? 0 : 1.2
                        }}
                    >
                        <div
                            className="cc-avatar"
                            style={{
                                '--cc-avatar-color': ownColor
                            }}
                        >
                            {ownName.charAt(0).toUpperCase()}
                        </div>

                        <strong>{ownName}</strong>
                    </motion.div>

                    <div className="cc-heart-stage">

                        {!reducedMotion &&
                            [0, 1, 2].map(index => (
                                <motion.div
                                    key={index}
                                    className="cc-ring"
                                    initial={{
                                        scale: 0.6,
                                        opacity: 0
                                    }}
                                    animate={{
                                        scale: [0.6, 1.8],
                                        opacity: [0, 0.6, 0]
                                    }}
                                    transition={{
                                        duration: 2.8,
                                        delay: 1.2 + index * 0.6,
                                        repeat: Infinity
                                    }}
                                />
                            ))
                        }

                        <motion.div
                            className="cc-main-heart"
                            initial={{
                                scale: reducedMotion ? 1 : 0,
                                opacity: 0
                            }}
                            animate={{
                                scale: reducedMotion
                                    ? 1
                                    : [0, 1.25, 1],
                                opacity: 1
                            }}
                            transition={{
                                delay: reducedMotion ? 0 : 0.9,
                                duration: 0.8
                            }}
                        >
                            <Heart
                                size={72}
                                fill="currentColor"
                                strokeWidth={1.5}
                            />
                        </motion.div>

                        <motion.svg
                            className="cc-arrow"
                            viewBox="0 0 120 120"
                            aria-hidden="true"
                            initial={{
                                x: reducedMotion ? 0 : -90,
                                y: reducedMotion ? 0 : 90,
                                opacity: 0
                            }}
                            animate={{
                                x: 0,
                                y: 0,
                                opacity: 1
                            }}
                            transition={{
                                delay: reducedMotion ? 0 : 1.7,
                                duration: 0.6
                            }}
                        >
                            <path
                                d="M18 102 L102 18"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                            />

                            <path
                                d="M85 20 L102 18 L100 35"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                fill="none"
                            />

                            <path
                                d="M18 102 L16 87 M18 102 L33 104"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                            />
                        </motion.svg>

                    </div>

                    <motion.div
                        className="cc-person"
                        initial={{
                            x: reducedMotion ? 0 : 70,
                            opacity: 0
                        }}
                        animate={{
                            x: 0,
                            opacity: 1
                        }}
                        transition={{
                            duration: reducedMotion ? 0 : 1.2
                        }}
                    >
                        <div
                            className="cc-avatar"
                            style={{
                                '--cc-avatar-color': partnerColor
                            }}
                        >
                            {partnerName.charAt(0).toUpperCase()}
                        </div>

                        <strong>{partnerName}</strong>
                    </motion.div>

                </div>

                <motion.h1
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{
                        delay: reducedMotion ? 0 : 2
                    }}
                >
                    ¡Ahora están juntos!
                </motion.h1>

                <motion.p
                    className="cc-message"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{
                        delay: reducedMotion ? 0 : 2.3
                    }}
                >
                    Hoy comienza un nuevo capítulo
                    de su historia.
                </motion.p>

                <motion.p
                    className="cc-dedication"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{
                        delay: reducedMotion ? 0 : 2.6
                    }}
                >
                    Un lugar para guardar sus recuerdos,
                    compartir sus sueños y disfrutar
                    cada pequeño momento juntos.
                </motion.p>

                <motion.div
                    className="cc-actions"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{
                        delay: reducedMotion ? 0 : 2.9
                    }}
                >
                    <button
                        type="button"
                        className="cc-continue"
                        onClick={onClose}
                    >
                        <Heart
                            size={18}
                            fill="currentColor"
                        />

                        Descubrir nuestro espacio
                    </button>

                    {soundEnabled && (
                        <button
                            type="button"
                            className="cc-sound"
                            onClick={() =>
                                void playCelebrationSound()
                            }
                        >
                            <Music size={16} />

                            Reproducir melodía
                        </button>
                    )}
                </motion.div>

                <span className="cc-footer">
                    Con cariño, The Time.
                </span>

            </motion.div>
        </motion.div>
    );
}
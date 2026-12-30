import { motion, useReducedMotion } from 'motion/react';
import { Heart, Sparkles, X, Music } from 'lucide-react';

import {
    playCelebrationSound
} from '../services/soundService';

import '../styles/anniversary-celebration.css';

export default function AnniversaryCelebration({
    profile,
    onClose
}) {
    const reducedMotion = useReducedMotion();

    const [startYear] = profile.anniversaryDate
        .split('-')
        .map(Number);

    const years = new Date().getFullYear() - startYear;

    const particles = Array.from(
        { length: 32 },
        (_, index) => ({
            id: index,
            left: (index * 37) % 100,
            size: 12 + (index % 5) * 6,
            delay: (index % 8) * 0.45,
            duration: 5 + (index % 4)
        })
    );

    return (
        <motion.div
            className="ac-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label="Celebración de aniversario"
            style={{
                '--ac-color':
                    profile.specialPersonColor || '#f472b6'
            }}
        >
            <div className="ac-background-glow" />

            {!reducedMotion && (
                <div
                    className="ac-particles"
                    aria-hidden="true"
                >
                    {particles.map(particle => (
                        <motion.div
                            key={particle.id}
                            className="ac-particle"
                            style={{
                                left: `${particle.left}%`
                            }}
                            initial={{
                                y: '110vh',
                                opacity: 0,
                                rotate: 0
                            }}
                            animate={{
                                y: '-20vh',
                                opacity: [0, 0.8, 0.6, 0],
                                rotate: [0, 25, -25, 0]
                            }}
                            transition={{
                                duration: particle.duration,
                                delay: particle.delay,
                                repeat: Infinity,
                                ease: 'linear'
                            }}
                        >
                            {particle.id % 3 === 0 ? (
                                <Sparkles
                                    size={particle.size}
                                />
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
                className="ac-close"
                onClick={onClose}
                aria-label="Cerrar celebración"
            >
                <X size={24} />
            </button>

            <motion.div
                className="ac-content"
                initial={{
                    opacity: 0,
                    scale: 0.9,
                    y: 25
                }}
                animate={{
                    opacity: 1,
                    scale: 1,
                    y: 0
                }}
                transition={{ duration: 0.8 }}
            >
                <motion.span
                    className="ac-label"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.3 }}
                >
                    HOY ES UN DÍA ESPECIAL
                </motion.span>

                <div className="ac-heart-stage">
                    {!reducedMotion &&
                        [0, 1, 2].map(index => (
                            <motion.div
                                key={index}
                                className="ac-ring"
                                initial={{
                                    scale: 0.7,
                                    opacity: 0
                                }}
                                animate={{
                                    scale: [0.7, 1.8],
                                    opacity: [0, 0.6, 0]
                                }}
                                transition={{
                                    duration: 3,
                                    delay: index * 0.8,
                                    repeat: Infinity
                                }}
                            />
                        ))
                    }

                    <motion.div
                        className="ac-main-heart"
                        animate={
                            reducedMotion
                                ? { scale: 1 }
                                : {
                                    scale: [
                                        1, 1.16, 1,
                                        1.09, 1
                                    ]
                                }
                        }
                        transition={{
                            duration: 1.8,
                            repeat: reducedMotion
                                ? 0
                                : Infinity,
                            repeatDelay: 0.7
                        }}
                    >
                        <Heart
                            size={75}
                            fill="currentColor"
                            strokeWidth={1.5}
                        />
                    </motion.div>
                </div>

                <motion.h1
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.7 }}
                >
                    ¡Feliz aniversario!
                </motion.h1>

                <motion.div
                    className="ac-names"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1.1 }}
                >
                    <span>{profile.name}</span>

                    <Heart
                        size={19}
                        fill="currentColor"
                    />

                    <span>
                        {profile.specialPersonName}
                    </span>
                </motion.div>

                <motion.div
                    className="ac-years"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 1.5 }}
                >
                    <strong>{years}</strong>

                    <span>
                        {years === 1
                            ? 'año juntos'
                            : 'años juntos'}
                    </span>
                </motion.div>

                <motion.p
                    className="ac-message"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1.9 }}
                >
                    Cada momento, cada sonrisa y cada
                    recuerdo forman parte de una historia
                    que merece seguir creciendo.
                </motion.p>

                <motion.p
                    className="ac-dedication"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 2.3 }}
                >
                    Por muchos años más de amor,
                    sueños y aventuras juntos.
                </motion.p>

                <motion.div
                    className="ac-actions"
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 2.7 }}
                >
                    <button
                        className="ac-continue"
                        onClick={onClose}
                    >
                        <Heart
                            size={18}
                            fill="currentColor"
                        />

                        Seguir escribiendo nuestra historia
                    </button>

                    <button
                        className="ac-sound"
                        onClick={() =>
                            void playCelebrationSound()
                        }
                    >
                        <Music size={16} />
                        Reproducir melodía
                    </button>
                </motion.div>

                <span className="ac-footer">
                    Con cariño, The Time.
                </span>
            </motion.div>
        </motion.div>
    );
}
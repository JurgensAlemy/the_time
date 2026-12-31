import { uiT } from "../services/i18n";
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import {
    motion,
    AnimatePresence,
    useReducedMotion
} from 'motion/react';

import {
    Heart, Sparkles, X
} from 'lucide-react';

import {
    getLetterTemplate
} from '../services/letterTemplates';

import '../styles/special-letters.css';
import '../styles/letter-presentation.css';

export function LetterEnvelope({
    letter,
    opened = false,
    large = false
}) {
    const template = getLetterTemplate(letter.templateId);
    const reducedMotion = useReducedMotion();

    return (
        <div
            className={`tt-envelope ${opened ? 'is-open' : ''
                } ${large ? 'is-large' : ''}`}
            aria-hidden="true"
            style={{
                '--envelope': template.envelope,
                '--paper': template.paper,
                '--ink': template.ink,
                '--accent': template.accent
            }}
        >
            <div className="tt-envelope-shell">

                <div className="tt-envelope-back" />

                <motion.div
                    className="tt-envelope-sheet"
                    initial={false}
                    animate={{
                        y: opened
                            ? large ? -64 : -23
                            : 4
                    }}
                    transition={{
                        duration: reducedMotion ? 0 : 0.55,
                        delay: opened && !reducedMotion
                            ? 0.25
                            : 0
                    }}
                >
                    <Heart
                        size={large ? 24 : 13}
                        fill="currentColor"
                    />

                    <span />
                    <span />
                    <span />
                </motion.div>

                <div className="tt-envelope-left" />
                <div className="tt-envelope-right" />
                <div className="tt-envelope-bottom" />

                <motion.div
                    className="tt-envelope-flap"
                    initial={false}
                    animate={{
                        rotateX: opened ? 180 : 0
                    }}
                    transition={{
                        duration: reducedMotion ? 0 : 0.55
                    }}
                />

                <AnimatePresence>
                    {!opened && (
                        <motion.div
                            className="tt-envelope-seal"
                            exit={{
                                opacity: 0,
                                scale: 0.5
                            }}
                            transition={{ duration: 0.15 }}
                        >
                            <Heart
                                size={large ? 19 : 11}
                                fill="currentColor"
                            />
                        </motion.div>
                    )}
                </AnimatePresence>

            </div>
        </div>
    );
}


export function LetterReader({
    letter,
    onClose
}) {
    const template = getLetterTemplate(letter.templateId);
    const reducedMotion = useReducedMotion();

    const [opened, setOpened] = useState(false);
    const [revealed, setRevealed] = useState(false);

    useEffect(() => {
        if (reducedMotion) {
            setOpened(true);
            setRevealed(true);
            return;
        }

        const first = setTimeout(
            () => setOpened(true),
            250
        );

        const second = setTimeout(
            () => setRevealed(true),
            1450
        );

        return () => {
            clearTimeout(first);
            clearTimeout(second);
        };

    }, [letter.id, reducedMotion]);

    useEffect(() => {
        function handleKey(event) {
            if (event.key === 'Escape') {
                onClose();
            }
        }

        window.addEventListener('keydown', handleKey);

        return () => {
            window.removeEventListener(
                'keydown',
                handleKey
            );
        };

    }, [onClose]);

    return createPortal(
        <motion.div
            className="sl-reader tt-letter-reader"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={uiT("Leer carta")}
            style={{
                '--letter-color': template.accent
            }}
        >
            <button
                type="button"
                className="sl-reader-close"
                onClick={onClose}
                aria-label={uiT("Cerrar carta")}
                autoFocus
            >
                <X size={23} />
            </button>

            <AnimatePresence mode="wait">

                {!revealed ? (
                    <motion.div
                        key="opening"
                        className="tt-opening-stage"
                        initial={{
                            opacity: 0,
                            scale: 0.88
                        }}
                        animate={{
                            opacity: 1,
                            scale: 1
                        }}
                        exit={{
                            opacity: 0,
                            scale: 0.95
                        }}
                    >
                        <Sparkles size={27} />

                        <LetterEnvelope
                            letter={letter}
                            opened={opened}
                            large
                        />

                        <p>{uiT("Una carta para ti...")}</p>
                    </motion.div>
                ) : (
                    <motion.article
                        key="paper"
                        className="sl-reading-paper tt-reading-paper"
                        initial={reducedMotion ? false : {
                            opacity: 0,
                            y: 40,
                            scale: 0.96
                        }}
                        animate={{
                            opacity: 1,
                            y: 0,
                            scale: 1
                        }}
                        transition={{
                            type: 'spring',
                            stiffness: 150,
                            damping: 22
                        }}
                        style={{
                            '--paper': template.paper,
                            '--ink': template.ink,
                            '--paper-accent': template.accent
                        }}
                    >
                        <Heart
                            size={28}
                            className="sl-reading-heart"
                            fill="currentColor"
                        />

                        <h1>{letter.title}</h1>

                        <div className="sl-paper-divider" />

                        <p className="sl-reading-recipient">{uiT("Para ")}{letter.recipient}:
                        </p>

                        <div className="sl-reading-content">
                            {letter.content}
                        </div>

                        <div className="sl-reading-signature">
                            <span>{uiT("Con cariño,")}</span>
                            <strong>{letter.sender}</strong>
                        </div>

                    </motion.article>
                )}

            </AnimatePresence>

        </motion.div>,
        document.body
    );
}
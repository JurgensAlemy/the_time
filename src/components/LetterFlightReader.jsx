import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState
} from 'react';

import { createPortal } from 'react-dom';

import {
    motion,
    useReducedMotion
} from 'motion/react';

import {
    Heart,
    X,
    FastForward
} from 'lucide-react';

import { LetterEnvelope } from './LetterPresentation';

import {
    getLetterTemplate
} from '../services/letterTemplates';

import '../styles/letter-flight-reader.css';

export default function LetterFlightReader({
    letter,
    onClose
}) {
    const reducedMotion = useReducedMotion();

    const template = getLetterTemplate(
        letter.templateId
    );

    const characters = useMemo(
        () => Array.from(letter.content ?? ''),
        [letter.content]
    );

    const [phase, setPhase] = useState(
        'sealed'
    );

    const [visibleCount, setVisibleCount] =
        useState(0);

    const paperRef = useRef(null);
    const closeRef = useRef(null);
    const overlayRef = useRef(null);
    const onCloseRef = useRef(onClose);
    const followWriting = useRef(true);

    onCloseRef.current = onClose;

    const horizontal = Math.min(
        window.innerWidth * 0.23,
        180
    );

    const vertical = Math.min(
        window.innerHeight * 0.20,
        135
    );

    function skipAnimation() {
        followWriting.current = false;

        setVisibleCount(characters.length);
        setPhase('done');

        if (paperRef.current) {
            paperRef.current.scrollTop = 0;
        }

        closeRef.current?.focus({
            preventScroll: true
        });
    }

    useEffect(() => {
        const previousOverflow =
            document.body.style.overflow;

        const previousFocus =
            document.activeElement;

        document.body.style.overflow = 'hidden';

        closeRef.current?.focus({
            preventScroll: true
        });

        function handleKey(event) {
            if (event.key === 'Escape') {
                onCloseRef.current();
            }

            if (event.key !== 'Tab') return;

            const controls = Array.from(
                overlayRef.current?.querySelectorAll(
                    'button:not([disabled]), [tabindex="0"]'
                ) ?? []
            );

            if (!controls.length) return;

            const first = controls[0];
            const last = controls[
                controls.length - 1
            ];

            if (
                event.shiftKey &&
                document.activeElement === first
            ) {
                event.preventDefault();
                last.focus();
            } else if (
                !event.shiftKey &&
                document.activeElement === last
            ) {
                event.preventDefault();
                first.focus();
            }
        }

        document.addEventListener(
            'keydown',
            handleKey
        );

        return () => {
            document.body.style.overflow =
                previousOverflow;

            document.removeEventListener(
                'keydown',
                handleKey
            );

            previousFocus?.focus?.({
                preventScroll: true
            });
        };
    }, []);

    useEffect(() => {
        if (reducedMotion) {
            setVisibleCount(characters.length);
            setPhase('done');
            return;
        }

        let timer;

        if (phase === 'sealed') {
            timer = setTimeout(() => {
                setPhase('unsealing');
            }, 650);
        }

        if (phase === 'unsealing') {
            timer = setTimeout(() => {
                setPhase('flying');
            }, 600);
        }

        return () => clearTimeout(timer);

    }, [
        phase,
        reducedMotion,
        characters.length
    ]);

    useEffect(() => {
        if (phase !== 'writing') return;

        if (!characters.length) {
            setPhase('done');
            return;
        }

        const duration = Math.min(
            12000,
            Math.max(
                1000,
                characters.length * 30
            )
        );

        const start = performance.now();

        let frame;

        function write(now) {
            const progress = Math.min(
                (now - start) / duration,
                1
            );

            setVisibleCount(
                Math.floor(
                    progress * characters.length
                )
            );

            if (progress < 1) {
                frame = requestAnimationFrame(write);
            } else {
                setPhase('done');
            }
        }

        frame = requestAnimationFrame(write);

        return () => cancelAnimationFrame(frame);

    }, [phase, characters.length]);

    useLayoutEffect(() => {
        if (
            paperRef.current &&
            followWriting.current &&
            (
                phase === 'writing' ||
                phase === 'done'
            )
        ) {
            paperRef.current.scrollTop =
                paperRef.current.scrollHeight;
        }
    }, [visibleCount, phase]);

    const showPaper = [
        'flying',
        'writing',
        'done'
    ].includes(phase);

    const showEnvelope = [
        'sealed',
        'unsealing',
        'flying'
    ].includes(phase);

    const flying = phase === 'flying';

    return createPortal(
        <div
            ref={overlayRef}
            className="tlf-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Lectura de carta"
            style={{
                '--tlf-paper': template.paper,
                '--tlf-ink': template.ink,
                '--tlf-accent': template.accent
            }}
        >
            <header className="tlf-toolbar">

                <span />

                <button
                    ref={closeRef}
                    type="button"
                    className="tlf-close"
                    aria-label="Cerrar carta"
                    onClick={onClose}
                >
                    <X size={22} />
                </button>

            </header>

            <div className="tlf-stage">

                {showEnvelope && (
                    <motion.div
                        className="tlf-envelope-stage"
                        initial={{
                            opacity: 0,
                            scale: 0.7
                        }}
                        animate={{
                            opacity: flying ? 0 : 1,
                            scale: flying ? 0.8 : 1
                        }}
                        transition={{
                            duration: 0.4,
                            delay: flying ? 0.2 : 0
                        }}
                    >
                        <LetterEnvelope
                            letter={letter}
                            opened={phase !== 'sealed'}
                            large
                        />
                    </motion.div>
                )}

                {showPaper && (
                    <motion.article
                        ref={paperRef}
                        className={
                            `tlf-paper ${flying ? 'is-flying' : ''
                            }`
                        }
                        initial={
                            flying
                                ? {
                                    x: 0,
                                    y: 72,
                                    rotate: 0,
                                    scale: 0.16
                                }
                                : false
                        }
                        animate={
                            flying
                                ? {
                                    x: [
                                        0,
                                        -horizontal,
                                        horizontal,
                                        -horizontal * 0.25,
                                        0
                                    ],
                                    y: [
                                        72,
                                        -vertical,
                                        -vertical * 0.3,
                                        vertical * 0.15,
                                        0
                                    ],
                                    rotate: [
                                        0,
                                        -18,
                                        17,
                                        -8,
                                        0
                                    ],
                                    scale: [
                                        0.16,
                                        0.32,
                                        0.45,
                                        0.7,
                                        1
                                    ]
                                }
                                : {
                                    x: 0,
                                    y: 0,
                                    rotate: 0,
                                    scale: 1
                                }
                        }
                        transition={
                            flying
                                ? {
                                    duration: 2.6,
                                    times: [
                                        0,
                                        0.25,
                                        0.50,
                                        0.75,
                                        1
                                    ],
                                    ease: 'easeInOut'
                                }
                                : { duration: 0 }
                        }
                        onAnimationComplete={() => {
                            if (phase === 'flying') {
                                setPhase('writing');
                            }
                        }}
                        tabIndex={flying ? -1 : 0}
                        aria-label="Contenido de la carta"
                        onScroll={event => {
                            const element =
                                event.currentTarget;

                            followWriting.current =
                                element.scrollHeight -
                                element.scrollTop -
                                element.clientHeight < 45;
                        }}
                    >
                        <div className="tlf-paper-decoration">
                            <Heart
                                size={25}
                                fill="currentColor"
                            />
                        </div>

                        {flying ? (
                            <div
                                className="tlf-paper-preview"
                                aria-hidden="true"
                            >
                                {Array.from(
                                    { length: 8 },
                                    (_, index) => (
                                        <span key={index} />
                                    )
                                )}
                            </div>
                        ) : (
                            <>
                                <h1>{letter.title}</h1>

                                <div className="tlf-divider" />

                                <p className="tlf-recipient">
                                    Para {letter.recipient}:
                                </p>

                                <div
                                    className={
                                        `tlf-content ${phase === 'writing'
                                            ? 'is-writing'
                                            : ''
                                        }`
                                    }
                                >
                                    {characters
                                        .slice(0, visibleCount)
                                        .join('')}
                                </div>

                                {phase === 'done' && (
                                    <div className="tlf-signature">
                                        <span>Con cariño,</span>
                                        <strong>
                                            {letter.sender}
                                        </strong>

                                        <Heart
                                            size={17}
                                            fill="currentColor"
                                        />
                                    </div>
                                )}

                            </>
                        )}
                    </motion.article>
                )}

            </div>

            <footer className="tlf-footer">

                {phase !== 'done' ? (
                    <button
                        type="button"
                        className="tlf-skip"
                        onClick={skipAnimation}
                    >
                        <FastForward size={16} />
                        Leer directamente
                    </button>
                ) : (
                    <span>
                        Desliza el papel para seguir leyendo
                    </span>
                )}

            </footer>

        </div>,
        document.body
    );
}
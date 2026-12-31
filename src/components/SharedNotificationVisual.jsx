import { uiT } from "../services/i18n";
import {
    useState,
    useEffect,
    useRef
} from 'react';

import {
    getCachedSharedNotificationPreview,
    refreshSharedNotificationPreview
} from '../services/sharedNotificationCacheService';

import {
    subscribeToNetwork
} from '../services/networkService';

import { LetterEnvelope } from './LetterPresentation';

export default function SharedNotificationVisual({
    item,
    icon: Icon,
    color
}) {
    const [preview, setPreview] = useState(null);
    const [photoUrl, setPhotoUrl] = useState('');

    const visualRef = useRef(null);

    useEffect(() => {
        if (
            !item.shared ||
            item.localReminder ||
            !['moment', 'letter'].includes(item.kind)
        ) return;

        let active = true;
        let started = false;
        let revision = 0;
        let unsubscribe = () => { };

        setPreview(null);

        async function load(connected) {
            const current = ++revision;

            try {
                const cached =
                    await getCachedSharedNotificationPreview(item);

                if (!active || current !== revision) {
                    return;
                }

                setPreview(cached);

                if (!connected) return;

                const updated =
                    await refreshSharedNotificationPreview(item);

                if (active && current === revision) {
                    setPreview(updated);
                }

            } catch (error) {
                console.warn(
                    'Vista previa no disponible:',
                    error.message
                );
            }
        }

        function start() {
            if (started || !active) return;

            started = true;

            unsubscribe = subscribeToNetwork(
                connected => {
                    void load(connected);
                }
            );
        }

        // Descargar únicamente las vistas previas
        // que estén próximas a aparecer en pantalla.
        let observer;

        if (
            typeof IntersectionObserver !== 'undefined' &&
            visualRef.current
        ) {
            observer = new IntersectionObserver(
                entries => {
                    if (
                        entries.some(entry =>
                            entry.isIntersecting
                        )
                    ) {
                        observer.disconnect();
                        start();
                    }
                },
                {
                    rootMargin: '120px'
                }
            );

            observer.observe(visualRef.current);

        } else {
            start();
        }

        return () => {
            active = false;
            revision++;

            observer?.disconnect();
            unsubscribe();
        };

    }, [
        item.id,
        item.shared,
        item.localReminder,
        item.kind,
        item.accountId,
        item.coupleId,
        item.sourceId,
        item.authorId
    ]);

    useEffect(() => {
        if (!(preview?.photo instanceof Blob)) {
            setPhotoUrl('');
            return;
        }

        const url = URL.createObjectURL(preview.photo);

        setPhotoUrl(url);

        return () => {
            URL.revokeObjectURL(url);
        };

    }, [preview?.photo]);

    return (
        <div
            ref={visualRef}
            className="nc-shared-visual"
        >
            {preview?.kind === 'moment' && photoUrl ? (

                <img
                    className="nc-shared-photo"
                    src={photoUrl}
                    alt={uiT("Fotografía del recuerdo compartido")}
                    loading="lazy"
                    onError={() => setPhotoUrl('')}
                />

            ) : preview?.kind === 'letter' ? (

                <div className="nc-shared-envelope">
                    <LetterEnvelope
                        letter={{
                            templateId: preview.templateId
                        }}
                        opened={false}
                    />
                </div>

            ) : (

                <div
                    className="nc-item-icon"
                    style={{
                        '--nc-color': color
                    }}
                >
                    <Icon size={22} />
                </div>

            )}
        </div>
    );
}
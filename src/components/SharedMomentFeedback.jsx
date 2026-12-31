import { uiT } from "../services/i18n";
import {
    useCallback,
    useEffect,
    useState
} from 'react';

import { createPortal } from 'react-dom';

import {
    CircleCheck,
    CloudOff,
    CircleAlert,
    X
} from 'lucide-react';

export function useMomentFeedback() {
    const [notice, setNotice] = useState(null);

    const notify = useCallback((
        title,
        message = '',
        type = 'success'
    ) => {
        setNotice({ title, message, type });
    }, []);

    useEffect(() => {
        if (!notice) return;

        const timer = window.setTimeout(() => {
            setNotice(null);
        }, 4500);

        return () => window.clearTimeout(timer);
    }, [notice]);

    return {
        notice,
        notify,
        dismiss: () => setNotice(null)
    };
}

export default function SharedMomentFeedback({
    notice,
    onClose
}) {
    if (!notice) return null;

    const Icon =
        notice.type === 'pending'
            ? CloudOff
            : notice.type === 'error'
                ? CircleAlert
                : CircleCheck;

    return createPortal(
        <div
            className={`moment-toast moment-toast-${notice.type}`}
            role={notice.type === 'error' ? 'alert' : 'status'}
        >
            <Icon size={24} />

            <div className="moment-toast-content">
                <strong>{notice.title}</strong>

                {notice.message && (
                    <p>{notice.message}</p>
                )}
            </div>

            <button
                type="button"
                onClick={onClose}
                aria-label={uiT("Cerrar aviso")}
            >
                <X size={17} />
            </button>
        </div>,
        document.body
    );
}
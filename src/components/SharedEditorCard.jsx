import { uiT } from "../services/i18n";
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import '../styles/shared-editor-card.css';

export default function SharedEditorCard({
    title,
    accent = '#f472b6',
    offline = false,
    children
}) {
    const dialogRef = useRef(null);
    const panelRef = useRef(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        const previousFocus = document.activeElement;

        const previousBodyOverflow =
            document.body.style.overflow;

        const previousRootOverflow =
            document.documentElement.style.overflow;

        document.body.style.overflow = 'hidden';
        document.documentElement.style.overflow = 'hidden';

        if (dialog && !dialog.open) {
            dialog.showModal();
        }

        panelRef.current?.focus({
            preventScroll: true
        });

        return () => {
            if (dialog?.open) {
                dialog.close();
            }

            document.body.style.overflow =
                previousBodyOverflow;

            document.documentElement.style.overflow =
                previousRootOverflow;

            if (previousFocus?.isConnected) {
                previousFocus.focus({
                    preventScroll: true
                });
            }
        };
    }, []);

    return createPortal(
        <dialog
            ref={dialogRef}
            className="shared-editor-dialog"
            aria-label={title}
            onCancel={event => event.preventDefault()}
            style={{
                '--editor-accent': accent,
                '--special-accent': accent
            }}
        >
            <div
                ref={panelRef}
                tabIndex={-1}
                className="shared-editor-panel"
            >
                {offline && (
                    <div className="shared-editor-offline">
                        <span />{uiT("Trabajando sin conexión")}</div>
                )}

                {children}
            </div>
        </dialog>,
        document.body
    );
}
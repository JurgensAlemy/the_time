import { uiT } from "../services/i18n";
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';
import '../styles/confirm-dialog.css';

export default function ConfirmDialog({
    open,
    title,
    message,
    children,
    confirmText = 'Confirmar',
    cancelText = 'Cancelar',
    onConfirm,
    onCancel,
    danger = true
}) {
    useEffect(() => {
        if (!open) return;

        function handleKeyDown(event) {
            if (event.key === 'Escape') {
                onCancel();
            }
        }

        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener(
                'keydown',
                handleKeyDown
            );
        };
    }, [open, onCancel]);

    return createPortal(
        <AnimatePresence>
            {open && (
                <motion.div
                    className="cd-overlay"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onCancel}
                >
                    <motion.div
                        className="cd-dialog"
                        role="alertdialog"
                        aria-modal="true"
                        aria-label={title}
                        initial={{ opacity: 0, scale: 0.92, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 10 }}
                        transition={{ duration: 0.2 }}
                        onClick={event => event.stopPropagation()}
                    >
                        <button
                            type="button"
                            className="cd-close"
                            aria-label={uiT("Cerrar")}
                            onClick={onCancel}
                        >
                            <X size={20} />
                        </button>

                        <div className="cd-icon">
                            <AlertTriangle size={32} />
                        </div>

                        <h2>{title}</h2>

                        <p>{message}</p>

                        {children && (
                            <div className="cd-extra">
                                {children}
                            </div>
                        )}

                        <div className="cd-actions">
                            <button
                                type="button"
                                className="cd-cancel"
                                onClick={onCancel}
                                autoFocus
                            >
                                {cancelText}
                            </button>

                            <button
                                type="button"
                                className={`cd-confirm ${danger ? 'danger' : ''
                                    }`}
                                onClick={onConfirm}
                            >
                                {confirmText}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
}
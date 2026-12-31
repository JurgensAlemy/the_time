import { uiT, uiFmt } from "../services/i18n";
import { motion } from 'motion/react';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';

export default function BulkDeleteConfirmation({
    events = [],
    onConfirm,
    onCancel
}) {
    const [deleting, setDeleting] = useState(false);

    const recurringCount = events.filter(
        event => event.seriesId
    ).length;

    const academicCount = events.filter(
        event => event.source === 'academicTask'
    ).length;

    async function handleConfirm() {
        if (deleting) return;

        setDeleting(true);

        try {
            await onConfirm();
        } finally {
            setDeleting(false);
        }
    }

    if (!events.length) return null;

    return (
        <div
            className="delete-modal-overlay"
            onClick={() => {
                if (!deleting) onCancel();
            }}
        >
            <motion.section
                className="delete-modal"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.2 }}
                onClick={e => e.stopPropagation()}
                role="alertdialog"
                aria-modal="true"
                aria-label={uiT("Eliminar actividades seleccionadas")}
            >
                <div className="delete-modal-icon">
                    <Trash2 size={28} />
                </div>

                <h2>{uiT("¿Eliminar actividades?")}</h2>

                <p>{uiT("Las actividades seleccionadas y sus recordatorios serán eliminados permanentemente.")}</p>

                <div className="delete-event-preview">
                    <span>{uiT("SELECCIÓN ACTUAL")}</span>

                    <strong>
                        {events.length}{uiT(" actividades seleccionadas")}</strong>

                    {recurringCount > 0 && (
                        <small>{uiT("Se eliminarán únicamente las ocurrencias recurrentes seleccionadas.")}</small>
                    )}

                    {academicCount > 0 && (
                        <small>{uiT("También se eliminarán ")}{academicCount}
                            {' '}{uiT("tareas vinculadas a Mis estudios.")}</small>
                    )}
                </div>

                <div className="delete-modal-actions">
                    <button
                        className="delete-cancel-button"
                        onClick={onCancel}
                        disabled={deleting}
                    >{uiT("Cancelar")}</button>

                    <button
                        className="delete-confirm-button"
                        onClick={handleConfirm}
                        disabled={deleting}
                    >
                        <Trash2 size={17} />

                        {deleting
                            ? uiT('Eliminando...')
                            : uiFmt("Eliminar ({{0}})",(events.length))}
                    </button>
                </div>
            </motion.section>
        </div>
    );
}
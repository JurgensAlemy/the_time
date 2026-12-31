import { uiT } from "../services/i18n";
import { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';

import ConfirmDialog from './ConfirmDialog';

import {
    deleteSharedMoment
} from '../services/sharedSpaceService';

export default function SharedMomentDelete({
    moment,
    accountId,
    coupleId,
    disabled = false,
    onDeleted
}) {
    const [open, setOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');

    const deleteLock = useRef(false);

    function handleCancel() {
        if (deleteLock.current) return;

        setOpen(false);
        setError('');
    }

    async function handleConfirm() {
        if (deleteLock.current || disabled || !open) return;

        deleteLock.current = true;
        setDeleting(true);
        setError('');

        try {
            await deleteSharedMoment({
                momentId: moment.id,
                expectedAccountId: accountId,
                expectedCoupleId: coupleId
            });

            setOpen(false);
            onDeleted();

        } catch (err) {
            setError(
                err.message ||
                uiT('No se pudo eliminar el recuerdo.')
            );
        } finally {
            deleteLock.current = false;
            setDeleting(false);
        }
    }

    return (
        <>
            <button
                type="button"
                className="shared-moment-delete"
                disabled={disabled}
                onClick={() => {
                    setError('');
                    setOpen(true);
                }}
            >
                <Trash2 size={15} />{uiT("Eliminar")}</button>

            <ConfirmDialog
                open={open}
                title={uiT("¿Eliminar recuerdo?")}
                message={
                    moment.photo_path
                        ? uiT('El recuerdo dejará de estar visible para ambos y su fotografía será eliminada.')
                        : uiT('Este recuerdo dejará de estar visible para ambos.')
                }
                confirmText={
                    deleting
                        ? uiT('Eliminando...')
                        : uiT('Sí, eliminar recuerdo')
                }
                cancelText={uiT("Conservar recuerdo")}
                onConfirm={handleConfirm}
                onCancel={handleCancel}
            >
                <strong>{moment.title}</strong>

                {error && (
                    <div
                        className="shared-moments-error"
                        role="alert"
                    >
                        {error}
                    </div>
                )}
            </ConfirmDialog>
        </>
    );
}
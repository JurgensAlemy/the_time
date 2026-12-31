import { uiT } from "../services/i18n";
import { useRef, useState } from 'react';
import { Camera, Check, X, Pencil } from 'lucide-react';

import {
    createSharedMoment,
    updateSharedMoment
} from '../services/sharedSpaceService';

function getTodayDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1)
        .padStart(2, '0');
    const day = String(today.getDate())
        .padStart(2, '0');

    return `${year}-${month}-${day}`;
}

export default function SharedMomentForm({
    accountId,
    coupleId,
    moment = null,
    onSaved,
    onCancel
}) {
    const isEditing = Boolean(moment?.id);

    const [title, setTitle] = useState(
        moment?.title ?? ''
    );

    const [description, setDescription] = useState(
        moment?.description ?? ''
    );

    const [date, setDate] = useState(
        moment?.date?.slice(0, 10) ?? getTodayDate()
    );

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const savingLock = useRef(false);

    async function handleSubmit(event) {
        event.preventDefault();

        if (savingLock.current) return;

        savingLock.current = true;
        setSaving(true);
        setError('');

        try {
            const values = {
                title,
                description,
                date,
                expectedAccountId: accountId,
                expectedCoupleId: coupleId
            };

            if (isEditing) {
                await updateSharedMoment({
                    ...values,
                    momentId: moment.id
                });
            } else {
                await createSharedMoment(values);
            }

            onSaved();

        } catch (err) {
            setError(
                err.message ||
                uiT('No se pudo guardar el recuerdo.')
            );
        } finally {
            savingLock.current = false;
            setSaving(false);
        }
    }

    return (
        <form
            className="shared-moment-form"
            onSubmit={handleSubmit}
        >
            <div className="shared-moment-form-heading">

                {isEditing
                    ? <Pencil size={21} />
                    : <Camera size={21} />
                }

                <h4>
                    {isEditing
                        ? uiT('Editar recuerdo')
                        : uiT('Nuevo recuerdo')
                    }
                </h4>
            </div>

            <label>{uiT("Título")}<input
                    type="text"
                    maxLength={100}
                    value={title}
                    onChange={event =>
                        setTitle(event.target.value)
                    }
                    placeholder={uiT("Un día inolvidable...")}
                    required
                    disabled={saving}
                />
            </label>

            <label>{uiT("Fecha")}<input
                    type="date"
                    value={date}
                    onChange={event =>
                        setDate(event.target.value)
                    }
                    required
                    disabled={saving}
                />
            </label>

            <label>{uiT("Descripción")}<textarea
                    rows={4}
                    maxLength={3000}
                    value={description}
                    onChange={event =>
                        setDescription(event.target.value)
                    }
                    placeholder={uiT("Cuéntanos qué hizo especial este momento...")}
                    disabled={saving}
                />
            </label>

            {error && (
                <div
                    className="shared-moments-error"
                    role="alert"
                >
                    {error}
                </div>
            )}

            <div className="shared-moment-form-actions">

                <button
                    type="button"
                    className="shared-moment-cancel"
                    onClick={onCancel}
                    disabled={saving}
                >
                    <X size={17} />{uiT("Cancelar")}</button>

                <button
                    type="submit"
                    className="shared-moment-save"
                    disabled={saving || !title.trim()}
                >
                    <Check size={17} />

                    {saving
                        ? uiT('Guardando...')
                        : isEditing
                            ? uiT('Guardar cambios')
                            : uiT('Guardar')
                    }
                </button>

            </div>

        </form>
    );
}
import { compressSharedPushImage } from '../services/sharedPushImageService';
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, X, Check } from 'lucide-react';

import SharedEditorCard from './SharedEditorCard';

import {
    compressImage
} from '../services/imageService';

import {
    replaceSharedMomentPhoto
} from '../services/sharedSpaceService';

import '../styles/shared-photo-replace.css';

export default function SharedMomentPhotoReplace({
    moment,
    accountId,
    coupleId,
    disabled = false,
    onUploaded
}) {
    const [expectedPath, setExpectedPath] =
        useState(null);

    const [photo, setPhoto] = useState(null);
    const [preview, setPreview] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const lock = useRef(false);
    const inputRef = useRef(null);

    useEffect(() => {
        if (!photo) {
            setPreview('');
            return;
        }

        const url = URL.createObjectURL(photo);

        setPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [photo]);

    if (
        moment.author_id !== accountId ||
        !moment.photo_path
    ) {
        return null;
    }

    function close() {
        if (lock.current) return;

        setExpectedPath(null);
        setPhoto(null);
        setError('');
    }

    async function selectPhoto(event) {
        const file = event.target.files?.[0];

        event.target.value = '';

        if (!file || lock.current) return;

        lock.current = true;
        setBusy(true);
        setError('');

        try {
            const compressed =
                await compressSharedPushImage(await compressImage(file));

            if (compressed.size > 5 * 1024 * 1024) {
                throw new Error(
                    'La fotografía supera los 5 MB.'
                );
            }

            setPhoto(compressed);

        } catch (err) {
            setError(
                err.message ||
                'No se pudo procesar la fotografía.'
            );

        } finally {
            lock.current = false;
            setBusy(false);
        }
    }

    async function save() {
        if (!photo || lock.current) return;

        lock.current = true;
        setBusy(true);
        setError('');

        try {
            await replaceSharedMomentPhoto(
                moment.id,
                photo,
                {
                    expectedAccountId: accountId,
                    expectedCoupleId: coupleId,
                    expectedPhotoPath: expectedPath
                }
            );

            setExpectedPath(null);
            setPhoto(null);

            onUploaded?.();

        } catch (err) {
            setError(
                err.message ||
                'No se pudo cambiar la fotografía.'
            );

        } finally {
            lock.current = false;
            setBusy(false);
        }
    }

    return (
        <>
            <button
                type="button"
                className="shared-photo-replace-button"
                disabled={disabled || busy}
                onClick={() =>
                    setExpectedPath(moment.photo_path)
                }
            >
                <ImagePlus size={17} />
                Cambiar fotografía
            </button>

            {expectedPath !== null && (
                <SharedEditorCard title="Cambiar fotografía">

                    <div className="shared-photo-replace">

                        <div className="shared-photo-replace-heading">

                            <div className="shared-photo-heading-icon">
                                <ImagePlus size={24} />
                            </div>

                            <div className="shared-photo-heading-text">
                                <h3>Cambiar fotografía</h3>
                                <p>Renueva la imagen de tu recuerdo</p>
                            </div>

                            <button
                                type="button"
                                disabled={busy}
                                onClick={close}
                                aria-label="Cerrar"
                            >
                                <X size={21} />
                            </button>

                        </div>

                        <input
                            ref={inputRef}
                            type="file"
                            accept="image/*"
                            disabled={busy}
                            onChange={selectPhoto}
                            hidden
                        />

                        <div className="shared-photo-replace-preview">

                            {preview ? (
                                <>
                                    <img
                                        src={preview}
                                        alt="Nueva fotografía"
                                    />

                                    <button
                                        type="button"
                                        className="shared-photo-choose"
                                        disabled={busy}
                                        onClick={() =>
                                            inputRef.current?.click()
                                        }
                                    >
                                        <ImagePlus size={17} />
                                        Elegir otra fotografía
                                    </button>
                                </>
                            ) : (
                                <div className="shared-photo-placeholder">

                                    <div className="shared-photo-placeholder-icon">
                                        <ImagePlus size={32} />
                                    </div>

                                    <strong>
                                        Selecciona una fotografía
                                    </strong>

                                    <p>
                                        Elige una imagen de tu galería
                                    </p>

                                    <button
                                        type="button"
                                        className="shared-photo-choose"
                                        disabled={busy}
                                        onClick={() =>
                                            inputRef.current?.click()
                                        }
                                    >
                                        <ImagePlus size={17} />
                                        Elegir fotografía
                                    </button>

                                </div>
                            )}

                        </div>

                        <div className="shared-photo-info">
                            Tu fotografía anterior se conservará hasta
                            guardar la nueva.
                        </div>

                        {error && (
                            <p
                                role="alert"
                                className="shared-photo-error"
                            >
                                {error}
                            </p>
                        )}

                        <div className="shared-photo-footer">

                            <button
                                type="button"
                                className="shared-photo-cancel"
                                disabled={busy}
                                onClick={close}
                            >
                                Cancelar
                            </button>

                            <button
                                type="button"
                                className="shared-photo-save"
                                disabled={!photo || busy}
                                onClick={save}
                            >
                                <Check size={18} />

                                {busy
                                    ? 'Procesando...'
                                    : 'Guardar fotografía'}
                            </button>

                        </div>

                    </div>

                </SharedEditorCard>
            )}
        </>
    );
}
import { compressSharedPushImage } from '../services/sharedPushImageService';
import { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw } from 'lucide-react';

import { compressImage } from '../services/imageService';

import {
    uploadSharedMomentPhoto,
    getSharedMomentPhoto
} from '../services/sharedSpaceService';

export default function SharedMomentPhoto({
    moment,
    accountId,
    coupleId,
    onUploaded
}) {
    const [preview, setPreview] = useState(null);
    const [revision, setRevision] = useState(0);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState('');

    const inputRef = useRef(null);
    const uploadLock = useRef(false);

    const photoPath = moment.photo_path;
    const isAuthor = moment.author_id === accountId;

    useEffect(() => {
        if (!photoPath) return;

        let active = true;
        let objectUrl = null;

        async function loadPhoto() {
            try {
                const photo = await getSharedMomentPhoto(
                    photoPath,
                    {
                        expectedAccountId: accountId,
                        expectedCoupleId: coupleId
                    }
                );

                if (!active) return;

                if (!(photo instanceof Blob)) {
                    throw new Error(
                        'No se pudo recuperar la fotografía.'
                    );
                }

                objectUrl = URL.createObjectURL(photo);

                setPreview({
                    path: photoPath,
                    url: objectUrl,
                    error: ''
                });

            } catch (error) {
                if (!active) return;

                setPreview({
                    path: photoPath,
                    url: null,
                    error: error.message ||
                        'No se pudo mostrar la fotografía.'
                });
            }
        }

        void loadPhoto();

        return () => {
            active = false;

            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };

    }, [photoPath, accountId, coupleId, revision]);

    async function handlePhotoSelection(event) {
        const file = event.target.files?.[0];

        event.target.value = '';

        if (!file || uploadLock.current || !isAuthor) return;

        uploadLock.current = true;
        setUploading(true);
        setUploadError('');

        try {
            const photo = await compressSharedPushImage(await compressImage(file));

            await uploadSharedMomentPhoto(
                moment.id,
                photo,
                {
                    expectedAccountId: accountId,
                    expectedCoupleId: coupleId
                }
            );

            onUploaded();

        } catch (error) {
            setUploadError(
                error.message ||
                'No se pudo subir la fotografía.'
            );
        } finally {
            uploadLock.current = false;
            setUploading(false);
        }
    }

    if (photoPath) {
        const current =
            preview?.path === photoPath
                ? preview
                : null;

        return (
            <div className="shared-photo-container">

                {!current ? (

                    <div className="shared-photo-loading">
                        <RefreshCw
                            size={20}
                            className="shared-moments-spinner"
                        />
                        Cargando fotografía...
                    </div>

                ) : current.error ? (

                    <div className="shared-photo-error">
                        <p>{current.error}</p>

                        <button
                            type="button"
                            onClick={() => {
                                setPreview(null);
                                setRevision(value => value + 1);
                            }}
                        >
                            Reintentar
                        </button>
                    </div>

                ) : (

                    <img
                        src={current.url}
                        alt={`Fotografía de ${moment.title}`}
                        className="shared-moment-image"
                    />

                )}

            </div>
        );
    }

    if (!isAuthor) return null;

    return (
        <div className="shared-photo-actions">

            <input
                ref={inputRef}
                type="file"
                accept="image/*"
                hidden
                disabled={uploading}
                onChange={handlePhotoSelection}
            />

            <button
                type="button"
                className="shared-photo-add"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
            >
                {uploading
                    ? <RefreshCw
                        size={17}
                        className="shared-moments-spinner"
                    />
                    : <Camera size={17} />
                }

                {uploading
                    ? 'Subiendo fotografía...'
                    : 'Añadir fotografía'
                }
            </button>

            {uploadError && (
                <div
                    className="shared-moments-error"
                    role="alert"
                >
                    {uploadError}
                </div>
            )}

        </div>
    );
}
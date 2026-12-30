
import { db } from './database';

import {
    compressImage,
    IMAGE_MAX_SIZE
} from './imageService';

const MIN_SAVING_BYTES = 50 * 1024;
const MIN_SAVING_RATIO = 0.15;

function getImageDimensions(photo) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        const url = URL.createObjectURL(photo);

        image.onload = () => {
            const dimensions = {
                width: image.naturalWidth,
                height: image.naturalHeight
            };

            URL.revokeObjectURL(url);
            resolve(dimensions);
        };

        image.onerror = () => {
            URL.revokeObjectURL(url);

            reject(new Error(
                'No se pudo analizar la fotografía.'
            ));
        };

        image.src = url;
    });
}

async function getPhotoCandidate(moment) {
    const photo = moment.photo;

    if (
        !(photo instanceof Blob) ||
        !photo.type.startsWith('image/') ||
        moment.photoOptimizationVersion >= 1
    ) {
        return null;
    }

    const dimensions = await getImageDimensions(photo);

    // Evitar recomprimir fotografías antiguas
    // que ya cumplen nuestra política de resolución.
    if (
        dimensions.width <= IMAGE_MAX_SIZE &&
        dimensions.height <= IMAGE_MAX_SIZE
    ) {
        return null;
    }

    // Limitar la optimización de recuerdos existentes
    // a fotografías JPEG.
    if (photo.type !== 'image/jpeg') {
        return null;
    }

    const optimized = await compressImage(photo);

    const savedBytes = photo.size - optimized.size;

    if (
        savedBytes < MIN_SAVING_BYTES ||
        savedBytes / photo.size < MIN_SAVING_RATIO
    ) {
        return null;
    }

    return {
        id: moment.id,
        title: moment.title,
        updatedAt: moment.updatedAt,
        originalBytes: photo.size,
        optimizedBytes: optimized.size,
        savedBytes,
        optimized
    };
}

export async function getPhotoOptimizationPreview() {
    const moments = await db.moments.toArray();

    const candidates = [];
    let totalPhotos = 0;
    let totalBytes = 0;
    let failed = 0;

    for (const moment of moments) {
        if (!(moment.photo instanceof Blob)) {
            continue;
        }

        totalPhotos++;
        totalBytes += moment.photo.size;

        try {
            const candidate = await getPhotoCandidate(moment);

            if (candidate) {
                const { optimized, ...summary } = candidate;
                candidates.push(summary);
            }
        } catch (error) {
            console.error(
                'Error analizando fotografía:',
                moment.id,
                error
            );

            failed++;
        }
    }

    return {
        totalPhotos,
        totalBytes,
        count: candidates.length,
        bytes: candidates.reduce(
            (total, item) => total + item.savedBytes,
            0
        ),
        candidates,
        failed
    };
}

export async function optimizeStoredPhotos(candidates) {
    let optimizedCount = 0;
    let savedBytes = 0;
    let skipped = 0;
    let failed = 0;

    for (const approved of candidates) {
        try {
            const moment = await db.moments.get(approved.id);

            if (
                !moment ||
                moment.updatedAt !== approved.updatedAt ||
                moment.photo?.size !== approved.originalBytes
            ) {
                skipped++;
                continue;
            }

            const candidate = await getPhotoCandidate(moment);

            if (!candidate) {
                skipped++;
                continue;
            }

            const updated = await db.transaction(
                'rw',
                db.moments,
                async () => {
                    const current = await db.moments.get(moment.id);

                    if (
                        !current ||
                        current.updatedAt !== moment.updatedAt ||
                        current.photo?.size !== candidate.originalBytes ||
                        current.photoOptimizationVersion >= 1
                    ) {
                        return false;
                    }

                    await db.moments.update(moment.id, {
                        photo: candidate.optimized,
                        photoOptimizationVersion: 1,
                        updatedAt: new Date().toISOString()
                    });

                    return true;
                }
            );

            if (updated) {
                optimizedCount++;
                savedBytes += candidate.savedBytes;
            } else {
                skipped++;
            }

        } catch (error) {
            console.error('Error optimizando fotografía:', error);
            failed++;
        }
    }

    return {
        optimizedCount,
        savedBytes,
        skipped,
        failed
    };
}

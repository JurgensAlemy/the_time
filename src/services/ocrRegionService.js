import {
    recognizeImage,
    OCR_MODES
} from './ocrService';

export async function recognizeRegion(
    image,
    region,
    onProgress = () => { },
    options = {}
) {
    const source = new Image();

    await new Promise((resolve, reject) => {
        source.onload = resolve;
        source.onerror = reject;
        source.src = image;
    });

    const x = Math.max(0, Math.floor(region.x));
    const y = Math.max(0, Math.floor(region.y));

    const width = Math.min(
        Math.ceil(region.width),
        source.naturalWidth - x
    );

    const height = Math.min(
        Math.ceil(region.height),
        source.naturalHeight - y
    );

    if (width <= 0 || height <= 0) {
        throw new Error('La región seleccionada no es válida.');
    }

    const scale = options.scale || 1;
    const padding = 20;

    const canvas = document.createElement('canvas');
    try {

        canvas.width = Math.ceil(width * scale) + padding * 2;
        canvas.height = Math.ceil(height * scale) + padding * 2;

        const context = canvas.getContext('2d');

        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);

        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';

        context.drawImage(
            source,
            x,
            y,
            width,
            height,
            padding,
            padding,
            width * scale,
            height * scale
        );

        const {
            session,
            ...recognitionOptions
        } = options;

        const recognize = session
            ? session.recognize
            : recognizeImage;

        const result = await recognize(
            canvas.toDataURL('image/png'),
            onProgress,
            {
                mode: OCR_MODES.BLOCK,
                ...recognitionOptions
            }
        );

        return {
            ...result,
            region: { x, y, width, height },
            words: result.words.map(word => ({
                ...word,
                x: x + (word.x - padding) / scale,
                y: y + (word.y - padding) / scale,
                width: word.width / scale,
                height: word.height / scale
            }))
        };

    } finally {
        canvas.width = 0;
        canvas.height = 0;
        source.onload = null;
        source.onerror = null;
        source.removeAttribute('src');
    }
}

export async function recognizeTextRegion(
    image,
    region,
    session,
    onProgress = () => { }
) {
    const result = await recognizeRegion(
        image,
        region,
        onProgress,
        {
            session,
            mode: OCR_MODES.BLOCK,
            whitelist: '',
            scale: 1.5,
            dpi: 360
        }
    );

    return {
        ...result,
        cleanText: result.text
            .replace(/\s+/g, ' ')
            .trim()
    };
}
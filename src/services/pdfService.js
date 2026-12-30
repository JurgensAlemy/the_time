import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export async function readPDF(file, onProgress = () => { }) {
    if (!file) {
        throw new Error('Selecciona un archivo PDF.');
    }

    if (!file.name.toLowerCase().endsWith('.pdf')) {
        throw new Error('El archivo debe ser un PDF.');
    }

    const buffer = await file.arrayBuffer();

    const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(buffer)
    });

    const pages = [];

    try {
        const pdf = await loadingTask.promise;
        for (let i = 1; i <= pdf.numPages; i++) {
            onProgress({
                current: i,
                total: pdf.numPages,
                message: `Procesando página ${i} de ${pdf.numPages}`
            });

            const page = await pdf.getPage(i);

            const textContent = await page.getTextContent();

            const text = textContent.items
                .map(item => item.str || '')
                .join(' ')
                .trim();

            const viewport = page.getViewport({
                scale: 5
            });

            const nativeWords = [];

            for (const item of textContent.items) {
                if (!item.str?.trim() || !item.transform) {
                    continue;
                }

                const transform = pdfjsLib.Util.transform(
                    viewport.transform,
                    item.transform
                );

                const height = Math.hypot(
                    transform[2],
                    transform[3]
                );

                const width = item.width * viewport.scale;

                const matches = [...item.str.matchAll(/\S+/g)];

                for (const match of matches) {
                    const start = match.index / item.str.length;
                    const proportion = match[0].length / item.str.length;

                    nativeWords.push({
                        text: match[0],
                        confidence: null,
                        x: transform[4] + width * start,
                        y: transform[5] - height,
                        width: width * proportion,
                        height,
                        source: 'native'
                    });
                }
            }

            const canvas = document.createElement('canvas');
            try {

                canvas.width = Math.ceil(viewport.width);
                canvas.height = Math.ceil(viewport.height);

                const context = canvas.getContext('2d');

                await page.render({
                    canvas,
                    canvasContext: context,
                    viewport
                }).promise;

                const imageData = context.getImageData(
                    0,
                    0,
                    canvas.width,
                    canvas.height
                );

                const pixels = imageData.data;
                const contrast = 1.4;

                for (let i = 0; i < pixels.length; i += 4) {
                    const gray =
                        pixels[i] * 0.299 +
                        pixels[i + 1] * 0.587 +
                        pixels[i + 2] * 0.114;

                    const value = Math.max(
                        0,
                        Math.min(
                            255,
                            (gray - 128) * contrast + 128
                        )
                    );

                    pixels[i] = value;
                    pixels[i + 1] = value;
                    pixels[i + 2] = value;
                }

                context.putImageData(imageData, 0, 0);

                pages.push({
                    pageNumber: i,
                    text,
                    hasText: text.length > 30,
                    nativeWords,
                    nativeWordCount: nativeWords.length,
                    image: canvas.toDataURL('image/png'),
                    width: canvas.width,
                    height: canvas.height
                });

                console.log(`Página ${i} - Extracción directa`, {
                    text,
                    totalWords: nativeWords.length,
                    words: nativeWords
                });

            } finally {
                canvas.width = 0;
                canvas.height = 0;
                page.cleanup();
            }
        }

        return {
            fileName: file.name,
            totalPages: pdf.numPages,
            pages
        };

    } finally {
        await loadingTask.destroy();
    }
}
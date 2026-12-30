import { createWorker, PSM } from 'tesseract.js';

export async function createOCRSession(
    language = 'spa'
) {
    let progressCallback = () => { };

    const worker = await createWorker(language, 1, {
        logger: message => {
            progressCallback({
                status: message.status,
                progress: Math.round(
                    (message.progress || 0) * 100
                )
            });
        }
    });

    let closed = false;

    return {
        async recognize(
            image,
            onProgress = () => { },
            options = {}
        ) {
            if (closed) {
                throw new Error('La sesión OCR está cerrada.');
            }

            const {
                mode = PSM.SPARSE_TEXT,
                whitelist = '',
                dpi = 360
            } = options;

            progressCallback = onProgress;

            await worker.setParameters({
                tessedit_pageseg_mode: mode,
                preserve_interword_spaces: '1',
                user_defined_dpi: String(dpi),
                tessedit_char_whitelist: whitelist
            });

            const result = await worker.recognize(
                image,
                {},
                {
                    text: true,
                    blocks: true,
                    tsv: true
                }
            );

            const words = [];

            for (const block of result.data.blocks || []) {
                for (const paragraph of block.paragraphs || []) {
                    for (const line of paragraph.lines || []) {
                        for (const word of line.words || []) {
                            words.push({
                                text: word.text,
                                confidence: word.confidence,
                                x: word.bbox.x0,
                                y: word.bbox.y0,
                                width: word.bbox.x1 - word.bbox.x0,
                                height: word.bbox.y1 - word.bbox.y0,
                                source: 'ocr'
                            });
                        }
                    }
                }
            }

            return {
                text: result.data.text,
                confidence: result.data.confidence,
                blocks: result.data.blocks,
                tsv: result.data.tsv,
                words,
                mode
            };
        },

        async close() {
            if (!closed) {
                closed = true;
                await worker.terminate();
            }
        }
    };
}

export async function recognizeImage(
    image,
    onProgress = () => { },
    options = {}
) {
    const session = await createOCRSession(
        options.language || 'spa'
    );

    try {
        return await session.recognize(
            image,
            onProgress,
            options
        );
    } finally {
        await session.close();
    }
}

export const OCR_MODES = {
    AUTO: PSM.AUTO,
    SPARSE: PSM.SPARSE_TEXT,
    BLOCK: PSM.SINGLE_BLOCK,
    COLUMN: PSM.SINGLE_COLUMN,
    LINE: PSM.SINGLE_LINE,
    WORD: PSM.SINGLE_WORD
};
export async function detectNumericRegions(image, region) {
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

    if (width <= 0 || height <= 0) return [];

    const canvas = document.createElement('canvas');
    try {

        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext('2d', {
            willReadFrequently: true
        });

        context.drawImage(
            source,
            x, y, width, height,
            0, 0, width, height
        );

        const pixels = context.getImageData(
            0, 0, width, height
        ).data;

        const activeRows = [];

        for (let row = 0; row < height; row++) {
            let darkPixels = 0;

            for (let col = 0; col < width; col++) {
                const index = (row * width + col) * 4;

                if (
                    pixels[index] < 150 &&
                    pixels[index + 3] > 128
                ) {
                    darkPixels++;
                }
            }

            if (darkPixels >= 2) {
                activeRows.push(row);
            }
        }

        const groups = [];

        for (const row of activeRows) {
            const last = groups[groups.length - 1];

            if (!last || row - last.end > 8) {
                groups.push({
                    start: row,
                    end: row
                });
            } else {
                last.end = row;
            }
        }

        return groups
            .filter(group => group.end - group.start >= 4)
            .map(group => {
                const top = Math.max(0, group.start - 10);

                const bottom = Math.min(
                    height,
                    group.end + 11
                );

                return {
                    x,
                    y: y + top,
                    width,
                    height: bottom - top
                };
            });

    } finally {
        canvas.width = 0;
        canvas.height = 0;
        source.onload = null;
        source.onerror = null;
        source.removeAttribute('src');
    }
}
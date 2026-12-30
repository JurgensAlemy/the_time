
export const IMAGE_MAX_SIZE = 1600;
export const IMAGE_QUALITY = 0.82;

export async function compressImage(file) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Selecciona una imagen válida.');
  }

  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);

    image.onload = () => {
      try {
        const scale = Math.min(
          1,
          IMAGE_MAX_SIZE / image.width,
          IMAGE_MAX_SIZE / image.height
        );

        const canvas = document.createElement('canvas');

        canvas.width = Math.max(
          1, Math.round(image.width * scale)
        );

        canvas.height = Math.max(
          1, Math.round(image.height * scale)
        );

        const context = canvas.getContext('2d');

        if (!context) {
          throw new Error(
            'No se pudo procesar la imagen.'
          );
        }

        context.fillStyle = '#ffffff';

        context.fillRect(
          0, 0, canvas.width, canvas.height
        );

        context.drawImage(
          image,
          0,
          0,
          canvas.width,
          canvas.height
        );

        canvas.toBlob(
          blob => {
            if (!blob) {
              reject(new Error(
                'No se pudo comprimir la imagen.'
              ));
              return;
            }

            if (
              file.type === 'image/jpeg' &&
              scale === 1 &&
              blob.size >= file.size
            ) {
              resolve(file);
              return;
            }

            resolve(blob);
          },
          'image/jpeg',
          IMAGE_QUALITY
        );
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(url);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo abrir la imagen.'));
    };

    image.src = url;
  });
}

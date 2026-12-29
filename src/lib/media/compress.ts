'use client';

export async function compressImageFile(
  file: File,
  maxDimension = 1200,
  quality = 0.78
): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= 250 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      const targetType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name, { type: targetType, lastModified: Date.now() }));
        },
        targetType,
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export async function compressFileInputChange(
  input: HTMLInputElement,
  maxDimension = 1200
) {
  const file = input.files?.[0];
  if (!file) return;
  const compressed = await compressImageFile(file, maxDimension);
  if (compressed !== file && typeof DataTransfer !== 'undefined') {
    const dt = new DataTransfer();
    dt.items.add(compressed);
    input.files = dt.files;
  }
}

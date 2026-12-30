import { LIMITS } from '../types';

/**
 * Compresses an uploaded image file in the browser into a compact WebP/JPEG data URL
 * so multiple product photos save fast and fit safely inside Firestore documents.
 */
export async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`"${file.name}" is not an image file.`);
  }
  if (file.type === 'image/svg+xml') {
    throw new Error('SVG files are not supported. Please upload PNG, JPG, or WebP.');
  }

  const bitmap = await loadImageElement(file);
  const maxDimension = 760;
  const qualities = [0.78, 0.68, 0.56, 0.45];
  const scales = [1, 0.85, 0.7, 0.55];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is unavailable in this browser.');
  }

  for (const scale of scales) {
    const targetMax = Math.round(maxDimension * scale);
    let width = bitmap.naturalWidth || bitmap.width;
    let height = bitmap.naturalHeight || bitmap.height;

    if (width > targetMax || height > targetMax) {
      const ratio = Math.min(targetMax / width, targetMax / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);

    for (const quality of qualities) {
      // Prefer WebP when supported for dramatically smaller sizes
      let dataUrl = canvas.toDataURL('image/webp', quality);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length <= 115000 && dataUrl.length <= LIMITS.IMAGE_DATA_MAX) {
        return dataUrl;
      }
    }
  }

  // Final conservative fallback
  const fallback = canvas.toDataURL('image/jpeg', 0.35);
  if (fallback.length <= LIMITS.IMAGE_DATA_MAX) {
    return fallback;
  }

  throw new Error(
    `"${file.name}" is too large even after compression. Try a smaller photo.`,
  );
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not read "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

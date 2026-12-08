// Downscale and encode images as WebP before encryption and upload.
export async function compressImage(file, { maxSide = 1024, quality = 0.8 } = {}) {
  let source;
  try {
    source = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));

    let blob;
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not create image canvas.');
      context.drawImage(source, 0, 0, width, height);
      blob = await canvas.convertToBlob({ type: 'image/webp', quality });
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not create image canvas.');
      context.drawImage(source, 0, 0, width, height);
      blob = await new Promise((resolve, reject) => {
        canvas.toBlob(result => result ? resolve(result) : reject(new Error('Image encoding failed.')), 'image/webp', quality);
      });
    }
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    source?.close?.();
  }
}

export const decompressImage = bytes => URL.createObjectURL(
  new Blob([bytes], { type: 'image/webp' })
);

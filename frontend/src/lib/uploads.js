// Uploads go through the API as one request. The host rejects a request body over about 4.5 MB (Vercel), so
// files are kept under 4 MB: photos are shrunk in the browser, other files get a clear message if too big.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_UPLOAD_LABEL = '4 MB';

export const tooLargeMessage = (name) => `${name || 'That file'} is larger than ${MAX_UPLOAD_LABEL}. Try a smaller file or a lower-resolution photo.`;

/** Shrinks an image until it fits under maxBytes. Returns the original file when it is not an image or already small. */
export async function shrinkImage(file, maxBytes = MAX_UPLOAD_BYTES * 0.85) {
  if (!file?.type?.startsWith('image/') || file.size <= maxBytes) return file;
  try {
    const bitmap = await createImageBitmap(file);
    for (const [maxSide, quality] of [[2400, 0.85], [1800, 0.8], [1400, 0.7], [1000, 0.6]]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));
      if (blob && blob.size <= maxBytes) return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    }
  } catch { /* the browser could not decode it (for example HEIC): fall through and let the size check explain */ }
  return file;
}

/**
 * The browser's image codec, used where `@everything/pdf` expects the platform to re-encode
 * images (images → PDF, PDF compression). Works on the main thread and in workers
 * (`createImageBitmap` + `OffscreenCanvas`), so tools call it from their worker.
 */

/** Size that fits `maxEdge` on the long side, keeping the aspect ratio. Never upscales. */
export function fitLongEdge(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= maxEdge || long <= 0) return { width, height };
  const k = maxEdge / long;
  return {
    width: Math.max(1, Math.round(width * k)),
    height: Math.max(1, Math.round(height * k)),
  };
}

/** True if a `w`×`h` image came back as `outW`×`outH` turned by 90° (landscape ↔ portrait). */
export function turnedSideways(w: number, h: number, outW: number, outH: number): boolean {
  if (w === h || outW === outH) return false;
  return w > h !== outW > outH;
}

export type JpegOptions = {
  maxEdge: number;
  /** 0..1 */
  quality: number;
  /**
   * `from-image` applies the EXIF rotation (photos from phones). `none` keeps the stored
   * pixels, for JPEGs inside PDFs, which viewers draw without EXIF.
   */
  orientation: 'from-image' | 'none';
};

export type EncodedJpeg = { bytes: Uint8Array; width: number; height: number };

/**
 * Decodes any image the browser can read (JPEG, PNG, WebP, GIF, AVIF, HEIC on Safari…),
 * scales it down to `maxEdge` and encodes it as a JPEG. Transparency becomes white.
 */
export async function encodeJpeg(source: Blob, options: JpegOptions): Promise<EncodedJpeg> {
  const bitmap = await createImageBitmap(source, { imageOrientation: options.orientation });
  try {
    const size = fitLongEdge(bitmap.width, bitmap.height, options.maxEdge);
    const canvas = new OffscreenCanvas(size.width, size.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser can’t draw images here.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: options.quality });
    if (blob.type !== 'image/jpeg') throw new Error('This browser can’t encode JPEG images.');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ...size };
  } finally {
    bitmap.close();
  }
}

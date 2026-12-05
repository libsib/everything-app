/**
 * The browser's image codec for the image tools: decode with `createImageBitmap` (EXIF
 * rotation applied), draw on an `OffscreenCanvas`, encode with `convertToBlob`. Works on the
 * page and in workers; the tools call it from their worker.
 */
import { IMAGE_FORMAT_MIME, type ImageFormat } from '@everything/media/image/convert';
import { detectImageKind, type ImageKind } from '@everything/media/image/exif';

import { isHeicName } from './imageFiles';

/** Sniffs the real format from the first bytes (names and MIME types can lie). */
export async function sniffImageKind(file: Blob): Promise<ImageKind> {
  return detectImageKind(new Uint8Array(await file.slice(0, 64).arrayBuffer()));
}

/** Why a picked image can't be opened, in words for the user. */
export async function decodeErrorMessage(file: Blob, name: string): Promise<string> {
  const kind = await sniffImageKind(file).catch(() => 'unknown' as const);
  if (kind === 'heic' || isHeicName(name)) {
    return `“${name}” is a HEIC photo, which this browser can’t open. Try Safari, convert it to JPEG first, or use the Everything app.`;
  }
  return `Couldn’t read “${name}”. It may be damaged or in a format this browser can’t open.`;
}

/** Decodes an image upright (EXIF orientation applied). Throws a user-facing message. */
export async function decodeImage(file: Blob, name: string): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(await decodeErrorMessage(file, name));
  }
}

export type Canvas2D = OffscreenCanvasRenderingContext2D;

/** A canvas of this size with a 2D context set up for high-quality scaling. */
export function makeCanvas(
  width: number,
  height: number,
): { canvas: OffscreenCanvas; ctx: Canvas2D } {
  const canvas = new OffscreenCanvas(Math.max(1, width), Math.max(1, height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser can’t draw images here.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

/**
 * Encodes a canvas. JPEG has no transparency, so callers fill a background first. Throws if
 * the browser silently fell back to another format (e.g. PNG for an unsupported WebP).
 */
export async function encodeCanvas(
  canvas: OffscreenCanvas,
  format: ImageFormat,
  quality: number,
): Promise<Blob> {
  const type = IMAGE_FORMAT_MIME[format];
  const blob = await canvas.convertToBlob(format === 'png' ? { type } : { type, quality });
  if (blob.type !== type) {
    throw new Error(`This browser can’t save ${format.toUpperCase()} images. Pick another format.`);
  }
  return blob;
}

/**
 * Draws `bitmap` scaled to width×height and encodes it. For JPEG the transparent parts become
 * white (as the app does); PNG and WebP keep transparency.
 */
export async function encodeBitmap(
  bitmap: ImageBitmap,
  width: number,
  height: number,
  format: ImageFormat,
  quality: number,
): Promise<Blob> {
  const { canvas, ctx } = makeCanvas(width, height);
  if (format === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  return encodeCanvas(canvas, format, quality);
}

let webp: Promise<boolean> | null = null;

/** True if this browser can encode WebP (Safari can't: it hands back a PNG). Cached. */
export function supportsWebpEncoding(): Promise<boolean> {
  webp ??= (async () => {
    try {
      if (typeof OffscreenCanvas === 'undefined') return false;
      const canvas = new OffscreenCanvas(1, 1);
      canvas.getContext('2d')?.fillRect(0, 0, 1, 1);
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.8 });
      return blob.type === 'image/webp';
    } catch {
      return false;
    }
  })();
  return webp;
}

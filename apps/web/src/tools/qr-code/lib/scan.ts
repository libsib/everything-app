/**
 * Decodes codes from pixels in the page. Uses the browser's `BarcodeDetector`
 * (Chrome/Edge on Android and macOS: QR plus EAN, UPC, Code 128…) when it can read
 * QR codes; otherwise jsQR (QR only), loaded on demand. Nothing leaves the page.
 */
import type { ScanHit } from '@everything/qr';

import { detectorFormatToType } from './glue';

type DetectedBarcode = { rawValue: string; format: string };
type BarcodeDetectorLike = { detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]> };
type BarcodeDetectorCtor = {
  new (options?: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats: () => Promise<string[]>;
};

/** Images are scaled down to this many pixels on the long side before decoding. */
const MAX_SIDE = 1600;

let detector: Promise<BarcodeDetectorLike | null> | null = null;

function nativeDetector(): Promise<BarcodeDetectorLike | null> {
  detector ??= (async () => {
    const Ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!Ctor) return null;
    try {
      const formats = await Ctor.getSupportedFormats();
      return formats.includes('qr_code') ? new Ctor({ formats }) : null;
    } catch {
      return null;
    }
  })();
  return detector;
}

/** Which decoder runs here, for a small note in the UI. */
export async function decoderName(): Promise<'native' | 'jsqr'> {
  return (await nativeDetector()) ? 'native' : 'jsqr';
}

/** Decodes the first code drawn on `canvas`, or null. */
export async function decodeCanvas(canvas: HTMLCanvasElement): Promise<ScanHit | null> {
  const native = await nativeDetector();
  if (native) {
    const [first] = await native.detect(canvas);
    return first ? { type: detectorFormatToType(first.format), data: first.rawValue } : null;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) return null;
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { default: jsQR } = await import('jsqr');
  const code = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
  return code ? { type: 'qr', data: code.data } : null;
}

/** Draws `source` (scaled to fit MAX_SIDE) onto `canvas`. */
export function drawScaled(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  width: number,
  height: number,
): void {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx?.drawImage(source, 0, 0, canvas.width, canvas.height);
}

/** Decodes the first code in an image file. Throws a readable error if it isn't an image. */
export async function scanImageFile(file: Blob): Promise<ScanHit | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This image couldn’t be opened. Try a PNG or JPEG.');
  }
  try {
    const canvas = document.createElement('canvas');
    drawScaled(canvas, bitmap, bitmap.width, bitmap.height);
    return await decodeCanvas(canvas);
  } finally {
    bitmap.close();
  }
}

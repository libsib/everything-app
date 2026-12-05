/**
 * The browser side of "make this JPEG fit under N KB": the search loop itself is
 * `searchKbTarget` in @everything/media/image/kb-target (shared with the app); this injects
 * the canvas encoder. Runs in workers.
 */
import {
  kbToBytes,
  searchKbTarget,
  type KbEncoder,
  type KbSearchResult,
} from '@everything/media/image/kb-target';

import { fitLongEdge } from './canvasJpeg';
import { encodeCanvas, makeCanvas } from './imageCodec';

export type JpegCandidate = { size: number; blob: Blob; width: number; height: number };

/**
 * Encodes `bitmap` as JPEG at a long edge and quality. The search tries several qualities per
 * edge, so the scaled canvas is drawn once per edge and reused. Transparency becomes white.
 */
export function canvasJpegEncoder(bitmap: ImageBitmap): KbEncoder<JpegCandidate> {
  let scaled: { edge: number; canvas: OffscreenCanvas } | null = null;
  return {
    async encode(edge, quality) {
      if (scaled?.edge !== edge) {
        const size = fitLongEdge(bitmap.width, bitmap.height, edge);
        const { canvas, ctx } = makeCanvas(size.width, size.height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size.width, size.height);
        ctx.drawImage(bitmap, 0, 0, size.width, size.height);
        scaled = { edge, canvas };
      }
      const blob = await encodeCanvas(scaled.canvas, 'jpeg', quality);
      return { size: blob.size, blob, width: scaled.canvas.width, height: scaled.canvas.height };
    },
  };
}

/** Largest JPEG of `bitmap` under `targetBytes` (or the smallest possible, `metTarget: false`). */
export function jpegUnder(
  bitmap: ImageBitmap,
  targetBytes: number,
  onProgress?: (fraction: number) => void,
): Promise<KbSearchResult<JpegCandidate>> {
  return searchKbTarget(
    Math.max(bitmap.width, bitmap.height),
    targetBytes,
    canvasJpegEncoder(bitmap),
    onProgress,
  );
}

export const jpegUnderKb = (bitmap: ImageBitmap, kb: number, onProgress?: (f: number) => void) =>
  jpegUnder(bitmap, kbToBytes(kb), onProgress);

/// The browser's JPEG re-encoder for `compressPdfImages` (also used by compress-target).
import type { ReencodeJpeg } from '@everything/pdf';

import { encodeJpeg, turnedSideways } from '../../../lib/canvasJpeg';

/**
 * Decodes with EXIF ignored: PDF viewers draw the stored pixels, so applying an EXIF rotation
 * would turn the photo. If the browser rotated it anyway (old engines), keep the original.
 */
export const reencodePdfJpeg: ReencodeJpeg = async (
  bytes,
  { width, height, maxEdge, quality, format = 'jpeg' },
) => {
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const out = await encodeJpeg(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }), {
    maxEdge,
    quality,
    orientation: 'none',
  });
  if (turnedSideways(width, height, out.width, out.height))
    throw new Error('Rotated by EXIF; leave this image as it was.');
  return out;
};

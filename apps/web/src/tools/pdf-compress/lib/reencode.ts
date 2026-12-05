/// The browser's JPEG re-encoder for `compressPdfImages` (also used by compress-target).
import type { ReencodeJpeg } from '@everything/pdf';

import { encodeJpeg, turnedSideways } from '../../../lib/canvasJpeg';

/**
 * Decodes with EXIF ignored: PDF viewers draw the stored pixels, so applying an EXIF rotation
 * would turn the photo. If the browser rotated it anyway (old engines), keep the original.
 */
export const reencodePdfJpeg: ReencodeJpeg = async (jpeg, { width, height, maxEdge, quality }) => {
  const out = await encodeJpeg(
    new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }),
    {
      maxEdge,
      quality,
      orientation: 'none',
    },
  );
  if (turnedSideways(width, height, out.width, out.height))
    throw new Error('Rotated by EXIF; leave this image as it was.');
  return out;
};

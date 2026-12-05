/// Re-encodes a PDF's JPEG photos (`compressPdfImages`) with the browser's codec.
import {
  compressPdfImages,
  LEVELS,
  savePdfBytes,
  type CompressLevel,
  type CompressStats,
  type ReencodeJpeg,
} from '@everything/pdf';

import { encodeJpeg, turnedSideways } from '../../lib/canvasJpeg';
import { openPdf, pdfBlob, type NeedsPassword } from '../../lib/pdf';
import { needsPassword } from '../../lib/pdfFiles';
import { serveWorkerJob } from '../../lib/workerJob';

export type CompressJob = { file: File; password?: string; level: CompressLevel };
/** `blob` is null when the PDF couldn't be made smaller. */
export type CompressResult =
  NeedsPassword | { kind: 'done'; stats: CompressStats; blob: Blob | null };

/**
 * Decodes with EXIF ignored: PDF viewers draw the stored pixels, so applying an EXIF rotation
 * would turn the photo. If the browser rotated it anyway (old engines), keep the original.
 */
const reencode: ReencodeJpeg = async (jpeg, { width, height, maxEdge, quality }) => {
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

serveWorkerJob<CompressJob, CompressResult, number>(async ({ file, password, level }, progress) => {
  const doc = await openPdf(file, password);
  if (needsPassword(doc)) return doc;
  const stats = await compressPdfImages(doc, LEVELS[level], reencode, progress);
  if (stats.recompressed === 0) return { kind: 'done', stats, blob: null };
  const blob = pdfBlob(await savePdfBytes(doc));
  return { kind: 'done', stats, blob: blob.size < file.size ? blob : null };
});

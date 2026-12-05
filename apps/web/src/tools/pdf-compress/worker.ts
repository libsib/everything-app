/// Re-encodes a PDF's JPEG photos (`compressPdfImages`) with the browser's codec.
import {
  compressPdfImages,
  LEVELS,
  savePdfBytes,
  type CompressLevel,
  type CompressStats,
} from '@everything/pdf';

import { openPdf, pdfBlob, type NeedsPassword } from '../../lib/pdf';
import { needsPassword } from '../../lib/pdfFiles';
import { serveWorkerJob } from '../../lib/workerJob';
import { reencodePdfJpeg } from './lib/reencode';

export type CompressJob = { file: File; password?: string; level: CompressLevel };
/** `blob` is null when the PDF couldn't be made smaller. */
export type CompressResult =
  NeedsPassword | { kind: 'done'; stats: CompressStats; blob: Blob | null };

serveWorkerJob<CompressJob, CompressResult, number>(async ({ file, password, level }, progress) => {
  const doc = await openPdf(file, password);
  if (needsPassword(doc)) return doc;
  const stats = await compressPdfImages(doc, LEVELS[level], reencodePdfJpeg, progress);
  if (stats.recompressed === 0) return { kind: 'done', stats, blob: null };
  const blob = pdfBlob(await savePdfBytes(doc));
  return { kind: 'done', stats, blob: blob.size < file.size ? blob : null };
});

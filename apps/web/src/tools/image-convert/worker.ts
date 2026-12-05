/// Converts / resizes / compresses each picked image with the browser's codec.
import { convertedName, type ImageFormat } from '@everything/media/image/convert';

import { fitLongEdge } from '../../lib/canvasJpeg';
import { decodeImage, encodeBitmap } from '../../lib/imageCodec';
import type { ImageOutput, ImageOutputs } from '../../lib/imageFiles';
import { withZip } from '../../lib/imageZip';
import { serveWorkerJob } from '../../lib/workerJob';

export type ConvertJob = {
  files: File[];
  format: ImageFormat;
  /** Long-edge limit in px; undefined keeps the original size. */
  maxEdge?: number;
  quality: number;
};

export type ConvertResult = ImageOutputs & {
  /** Files that couldn't be read (e.g. HEIC outside Safari), with why. */
  failed: { name: string; message: string }[];
  /** Total size of the inputs that converted, and of their outputs. */
  beforeBytes: number;
  afterBytes: number;
};

serveWorkerJob<ConvertJob, ConvertResult, number>(async (job, progress) => {
  const outputs: ImageOutput[] = [];
  const failed: ConvertResult['failed'] = [];
  let beforeBytes = 0;
  for (const [i, file] of job.files.entries()) {
    // One image at a time keeps memory flat for big batches.
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await decodeImage(file, file.name);
      const size = fitLongEdge(bitmap.width, bitmap.height, job.maxEdge ?? Infinity);
      const blob = await encodeBitmap(bitmap, size.width, size.height, job.format, job.quality);
      outputs.push({ name: convertedName(file.name, job.format), blob, ...size });
      beforeBytes += file.size;
    } catch (e) {
      failed.push({ name: file.name, message: e instanceof Error ? e.message : String(e) });
    } finally {
      bitmap?.close();
    }
    progress((i + 1) / job.files.length);
  }
  if (outputs.length === 0 && failed.length > 0) throw new Error(failed[0].message);
  const zipped = await withZip(outputs, 'converted-images.zip');
  const afterBytes = outputs.reduce((n, o) => n + o.blob.size, 0);
  return { ...zipped, failed, beforeBytes, afterBytes };
});

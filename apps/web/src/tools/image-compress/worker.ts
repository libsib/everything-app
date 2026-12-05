/// Compresses photos with the browser's codec: one for the live preview, or the whole batch.
import {
  batchTotals,
  compressedName,
  compressFormat,
  compressOutcome,
  sourceFormat,
  type CompressFormat,
} from '@everything/media/image/compress';
import type { ImageFormat } from '@everything/media/image/convert';

import { fitLongEdge } from '../../lib/canvasJpeg';
import { decodeImage, encodeBitmap } from '../../lib/imageCodec';
import type { ImageOutput, ImageOutputs } from '../../lib/imageFiles';
import { withZip } from '../../lib/imageZip';
import { serveWorkerJob } from '../../lib/workerJob';

export type CompressSettings = {
  /** Encoder quality 0..1. */
  quality: number;
  format: CompressFormat;
  /** Long-edge limit in px; undefined keeps the size. */
  maxEdge?: number;
  /** Whether this browser can encode WebP (else WebP falls back to JPEG). */
  canWebp: boolean;
};

export type CompressedItem = {
  /** The re-encoded file (even when it came out bigger), for the preview. */
  encoded: Blob;
  format: ImageFormat;
  width: number;
  height: number;
  originalBytes: number;
  finalBytes: number;
  keptOriginal: boolean;
  savedPct: number;
};

export type CompressJob =
  | { kind: 'preview'; file: File; settings: CompressSettings }
  | { kind: 'batch'; files: File[]; settings: CompressSettings };

export type BatchItem = Omit<CompressedItem, 'encoded'> & { name: string };

export type CompressResult =
  | { kind: 'preview'; item: CompressedItem }
  | (ImageOutputs & {
      kind: 'batch';
      /** Per output, same order as `files`. */
      items: BatchItem[];
      failed: { name: string; message: string }[];
      before: number;
      after: number;
      savedPct: number;
    });

async function compressOne(file: File, s: CompressSettings): Promise<CompressedItem> {
  const bitmap = await decodeImage(file, file.name);
  try {
    const size = fitLongEdge(bitmap.width, bitmap.height, s.maxEdge ?? Infinity);
    const format = compressFormat(s.format, sourceFormat(file.name, file.type), s.canWebp);
    const encoded = await encodeBitmap(bitmap, size.width, size.height, format, s.quality);
    const outcome = compressOutcome(file.size, encoded.size);
    return {
      encoded,
      format,
      ...(outcome.keptOriginal ? { width: bitmap.width, height: bitmap.height } : size),
      originalBytes: file.size,
      ...outcome,
    };
  } finally {
    bitmap.close();
  }
}

serveWorkerJob<CompressJob, CompressResult, number>(async (job, progress) => {
  if (job.kind === 'preview') {
    return { kind: 'preview', item: await compressOne(job.file, job.settings) };
  }
  const outputs: ImageOutput[] = [];
  const items: BatchItem[] = [];
  const failed: { name: string; message: string }[] = [];
  for (const [i, file] of job.files.entries()) {
    // One image at a time keeps memory flat for big batches.
    try {
      const { encoded, ...item } = await compressOne(file, job.settings);
      const name = item.keptOriginal ? file.name : compressedName(file.name, item.format);
      const blob = item.keptOriginal ? file : encoded;
      outputs.push({ name, blob, width: item.width, height: item.height });
      items.push({ ...item, name });
    } catch (e) {
      failed.push({ name: file.name, message: e instanceof Error ? e.message : String(e) });
    }
    progress((i + 1) / job.files.length);
  }
  if (outputs.length === 0 && failed.length > 0) throw new Error(failed[0].message);
  const zipped = await withZip(outputs, 'compressed-images.zip');
  return { kind: 'batch', ...zipped, items, failed, ...batchTotals(items) };
});

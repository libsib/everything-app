/**
 * PDF batch & single-file compression on mobile (delegates image/structure optimization
 * and optional page rasterization to `@/core/pdf`).
 */
import { LEVELS, RASTER_LEVELS, type CompressLevel, type CompressStats } from '@everything/pdf';
import { percentSaved } from '@everything/shared';

import { baseName, writeOutput, type OutputFile, type PickedFile } from '@/core/media';
import { errorMessage, flattenPdfFile, optimizePdfFile } from '@/core/pdf';

export type { CompressStats } from '@everything/pdf';
export type CompressResult = {
  output: OutputFile | null;
  stats: CompressStats;
  flattened?: boolean;
  pageCount?: number;
};

export type BatchItemStatus =
  | { status: 'queued' }
  | { status: 'running' }
  | {
      status: 'done';
      output: OutputFile;
      stats: CompressStats;
      savedPct: number;
      flattened?: boolean;
      pageCount?: number;
    }
  | { status: 'compact'; stats: CompressStats; flattened?: boolean }
  | { status: 'error'; message: string };

export type BatchPdfResult = {
  totalBefore: number;
  totalAfter: number;
  savedPct: number;
  compressedOutputs: OutputFile[];
  items: Record<string, BatchItemStatus>;
};

export async function compressPdf(
  file: PickedFile,
  level: CompressLevel,
  flatten: boolean,
  onProgress: (fraction: number) => void,
): Promise<CompressResult> {
  const outName = `${baseName(file.name)}-compressed.pdf`;
  if (flatten) {
    const { bytes, pageCount } = await flattenPdfFile(file.uri, RASTER_LEVELS[level], onProgress);
    const emptyStats: CompressStats = { images: 0, recompressed: 0, optimized: 0 };
    if (bytes.length >= file.size) {
      return { output: null, stats: emptyStats, flattened: true, pageCount };
    }
    const output = await writeOutput(outName, bytes);
    return { output, stats: emptyStats, flattened: true, pageCount };
  }

  const { bytes, stats } = await optimizePdfFile(file.uri, LEVELS[level], onProgress);
  if (bytes.length >= file.size) return { output: null, stats };
  const output = await writeOutput(outName, bytes);
  return { output, stats };
}

/** Sequentially compresses one or more PDFs, reporting overall progress and per-item status. */
export async function compressBatchPdfs(
  files: readonly PickedFile[],
  level: CompressLevel,
  flatten: boolean,
  onProgress: (fraction: number) => void,
  onItemUpdate: (fileId: string, status: BatchItemStatus) => void,
): Promise<BatchPdfResult> {
  const items: Record<string, BatchItemStatus> = {};
  const compressedOutputs: OutputFile[] = [];
  let totalBefore = 0;
  let totalAfter = 0;

  for (const [index, file] of files.entries()) {
    const running: BatchItemStatus = { status: 'running' };
    items[file.id] = running;
    onItemUpdate(file.id, running);

    try {
      const res = await compressPdf(file, level, flatten, (fraction) => {
        onProgress((index + fraction) / files.length);
      });
      if (res.output) {
        const savedPct = percentSaved(file.size, res.output.size);
        const doneStatus: BatchItemStatus = {
          status: 'done',
          output: res.output,
          stats: res.stats,
          savedPct,
          flattened: res.flattened,
          pageCount: res.pageCount,
        };
        items[file.id] = doneStatus;
        onItemUpdate(file.id, doneStatus);
        compressedOutputs.push(res.output);
        totalBefore += file.size;
        totalAfter += res.output.size;
      } else {
        const compactStatus: BatchItemStatus = {
          status: 'compact',
          stats: res.stats,
          flattened: res.flattened,
        };
        items[file.id] = compactStatus;
        onItemUpdate(file.id, compactStatus);
        totalBefore += file.size;
        totalAfter += file.size;
      }
    } catch (e) {
      const errStatus: BatchItemStatus = { status: 'error', message: errorMessage(e) };
      items[file.id] = errStatus;
      onItemUpdate(file.id, errStatus);
      totalBefore += file.size;
      totalAfter += file.size;
    }

    onProgress((index + 1) / files.length);
  }

  return {
    totalBefore,
    totalAfter,
    savedPct: percentSaved(totalBefore, totalAfter),
    compressedOutputs,
    items,
  };
}

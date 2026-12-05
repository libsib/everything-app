/**
 * Device side of PDF compression: the JPEG re-encode (expo-image-manipulator via `toJpeg`)
 * and file IO. Which images to touch and how they're swapped in is in '@everything/pdf'.
 */
import { File, Paths } from 'expo-file-system';
import {
  compressPdfImages,
  type CompressStats,
  type Level,
  type ReencodeJpeg,
} from '@everything/pdf';
import { percentSaved } from '@everything/shared';

import { baseName, deleteFile, toJpeg, type OutputFile, type PickedFile } from '@/core/media';
import { errorMessage, loadPdf, savePdf } from '@/core/pdf';

export type { CompressStats } from '@everything/pdf';
export type CompressResult = { output: OutputFile | null; stats: CompressStats };

export type BatchItemStatus =
  | { status: 'queued' }
  | { status: 'running' }
  | { status: 'done'; output: OutputFile; stats: CompressStats; savedPct: number }
  | { status: 'compact'; stats: CompressStats }
  | { status: 'error'; message: string };

export type BatchPdfResult = {
  totalBefore: number;
  totalAfter: number;
  savedPct: number;
  compressedOutputs: OutputFile[];
  items: Record<string, BatchItemStatus>;
};

let tempSeq = 0;

/** Round-trips the JPEG through a cache file, since the image manipulator works on uris. */
const reencodeJpeg: ReencodeJpeg = async (original, options) => {
  const temp = new File(Paths.cache, `pdfimg-${Date.now().toString(36)}-${tempSeq++}.jpg`);
  let jpegUri: string | null = null;
  try {
    await temp.write(original);
    const jpeg = await toJpeg(temp.uri, options);
    jpegUri = jpeg.uri;
    const bytes = await new File(jpeg.uri).bytes();
    return { bytes, width: jpeg.width, height: jpeg.height };
  } finally {
    deleteFile(temp.uri);
    if (jpegUri) deleteFile(jpegUri);
  }
};

export async function compressPdf(
  file: PickedFile,
  level: Level,
  onProgress: (fraction: number) => void,
): Promise<CompressResult> {
  const doc = await loadPdf(file.uri);
  const stats = await compressPdfImages(doc, level, reencodeJpeg, onProgress);
  if (stats.recompressed === 0) return { output: null, stats };

  const output = await savePdf(doc, `${baseName(file.name)}-compressed.pdf`);
  if (output.size >= file.size) {
    deleteFile(output.uri);
    return { output: null, stats };
  }
  return { output, stats };
}

/** Sequentially compresses one or more PDFs, reporting overall progress and per-item status. */
export async function compressBatchPdfs(
  files: readonly PickedFile[],
  level: Level,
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
      const res = await compressPdf(file, level, (fraction) => {
        onProgress((index + fraction) / files.length);
      });
      if (res.output) {
        const savedPct = percentSaved(file.size, res.output.size);
        const doneStatus: BatchItemStatus = {
          status: 'done',
          output: res.output,
          stats: res.stats,
          savedPct,
        };
        items[file.id] = doneStatus;
        onItemUpdate(file.id, doneStatus);
        compressedOutputs.push(res.output);
        totalBefore += file.size;
        totalAfter += res.output.size;
      } else {
        const compactStatus: BatchItemStatus = { status: 'compact', stats: res.stats };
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

/// Re-encodes embedded images + optimizes PDF structure, or builds flattened PDFs from rendered pages.
import {
  appendRasterizedPage,
  compressPdfImages,
  LEVELS,
  PDFDocument,
  savePdfBytes,
  type CompressLevel,
  type CompressStats,
  type RasterizedPageInput,
} from '@everything/pdf';
import { buildStoredZip, dedupeNames, ZIP_MIME } from '@everything/zip';

import { openPdf, pdfBlob, type NeedsPassword, type PdfOutput } from '../../lib/pdf';
import { baseName, needsPassword } from '../../lib/pdfFiles';
import { serveWorkerJob } from '../../lib/workerJob';
import { reencodePdfJpeg } from './lib/reencode';

export type BatchCompressInput = {
  file: File;
  password?: string;
};

export type RasterCompressInput = {
  fileName: string;
  beforeBytes: number;
  pages: RasterizedPageInput[];
};

export type CompressJob =
  | { kind?: 'optimize'; files: BatchCompressInput[]; level: CompressLevel }
  | { kind: 'rasterize'; files: RasterCompressInput[] };

export type BatchItemResult =
  | {
      kind: 'done';
      fileName: string;
      beforeBytes: number;
      stats: CompressStats;
      pageCount?: number;
      flattened?: boolean;
      blob: Blob;
    }
  | {
      kind: 'compact';
      fileName: string;
      beforeBytes: number;
      stats: CompressStats;
      flattened?: boolean;
    }
  | { kind: 'needs-password'; fileName: string; wrongPassword: boolean }
  | { kind: 'error'; fileName: string; message: string };

export type BatchCompressResult = {
  items: BatchItemResult[];
  /** Present when running on a single PDF that needs a password. */
  needsPassword?: NeedsPassword;
  zip?: PdfOutput;
};

async function packZipIfMultiple(packed: PdfOutput[]): Promise<PdfOutput | undefined> {
  if (packed.length < 2) return undefined;
  const names = dedupeNames(packed.map((p) => p.name));
  const entries = await Promise.all(
    packed.map(async (p, idx) => ({
      name: names[idx],
      bytes: new Uint8Array(await p.blob.arrayBuffer()),
    })),
  );
  const bytes = buildStoredZip(entries);
  return {
    name: 'compressed-pdfs.zip',
    blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: ZIP_MIME }),
  };
}

serveWorkerJob<CompressJob, BatchCompressResult, number>(async (job, progress) => {
  const items: BatchItemResult[] = [];
  const packed: PdfOutput[] = [];

  if (job.kind === 'rasterize') {
    for (const [index, entry] of job.files.entries()) {
      const startFraction = index / job.files.length;
      const span = 1 / job.files.length;
      try {
        const outDoc = await PDFDocument.create();
        for (const [pIdx, page] of entry.pages.entries()) {
          await appendRasterizedPage(outDoc, page);
          progress(startFraction + ((pIdx + 1) / Math.max(1, entry.pages.length)) * span);
        }
        const blob = pdfBlob(await savePdfBytes(outDoc));
        const emptyStats: CompressStats = { images: 0, recompressed: 0, optimized: 0 };
        if (blob.size < entry.beforeBytes) {
          items.push({
            kind: 'done',
            fileName: entry.fileName,
            beforeBytes: entry.beforeBytes,
            stats: emptyStats,
            pageCount: entry.pages.length,
            flattened: true,
            blob,
          });
          packed.push({ name: `${baseName(entry.fileName)}-compressed.pdf`, blob });
        } else {
          items.push({
            kind: 'compact',
            fileName: entry.fileName,
            beforeBytes: entry.beforeBytes,
            stats: emptyStats,
            flattened: true,
          });
        }
      } catch (e) {
        items.push({
          kind: 'error',
          fileName: entry.fileName,
          message: e instanceof Error ? e.message : 'Compression failed',
        });
      }
      progress((index + 1) / job.files.length);
    }

    return { items, zip: await packZipIfMultiple(packed) };
  }

  const preset = LEVELS[job.level];
  for (const [index, entry] of job.files.entries()) {
    const startFraction = index / job.files.length;
    const span = 1 / job.files.length;

    try {
      const doc = await openPdf(entry.file, entry.password);
      if (needsPassword(doc)) {
        if (job.files.length === 1) {
          return {
            items: [
              {
                kind: 'needs-password',
                fileName: entry.file.name,
                wrongPassword: doc.wrongPassword,
              },
            ],
            needsPassword: doc,
          };
        }
        items.push({
          kind: 'needs-password',
          fileName: entry.file.name,
          wrongPassword: doc.wrongPassword,
        });
        progress((index + 1) / job.files.length);
        continue;
      }

      const stats = await compressPdfImages(doc, preset, reencodePdfJpeg, (p) =>
        progress(startFraction + p * span),
      );

      const blob = pdfBlob(await savePdfBytes(doc));
      if (blob.size < entry.file.size) {
        const outName = `${baseName(entry.file.name)}-compressed.pdf`;
        items.push({
          kind: 'done',
          fileName: entry.file.name,
          beforeBytes: entry.file.size,
          stats,
          blob,
        });
        packed.push({ name: outName, blob });
      } else {
        items.push({
          kind: 'compact',
          fileName: entry.file.name,
          beforeBytes: entry.file.size,
          stats,
        });
      }
    } catch (e) {
      items.push({
        kind: 'error',
        fileName: entry.file.name,
        message: e instanceof Error ? e.message : 'Compression failed',
      });
    }
    progress((index + 1) / job.files.length);
  }

  return { items, zip: await packZipIfMultiple(packed) };
});

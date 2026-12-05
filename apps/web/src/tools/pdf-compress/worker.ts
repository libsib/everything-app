/// Re-encodes JPEG photos in one or more PDFs (`compressPdfImages`) with the browser's codec.
import {
  compressPdfImages,
  LEVELS,
  savePdfBytes,
  type CompressLevel,
  type CompressStats,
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

export type CompressJob = {
  files: BatchCompressInput[];
  level: CompressLevel;
};

export type BatchItemResult =
  | { kind: 'done'; fileName: string; beforeBytes: number; stats: CompressStats; blob: Blob }
  | { kind: 'compact'; fileName: string; beforeBytes: number; stats: CompressStats }
  | { kind: 'needs-password'; fileName: string; wrongPassword: boolean }
  | { kind: 'error'; fileName: string; message: string };

export type BatchCompressResult = {
  items: BatchItemResult[];
  /** Present when running on a single PDF that needs a password. */
  needsPassword?: NeedsPassword;
  zip?: PdfOutput;
};

serveWorkerJob<CompressJob, BatchCompressResult, number>(async ({ files, level }, progress) => {
  const items: BatchItemResult[] = [];
  const packed: PdfOutput[] = [];
  const preset = LEVELS[level];

  for (const [index, entry] of files.entries()) {
    const startFraction = index / files.length;
    const span = 1 / files.length;

    try {
      const doc = await openPdf(entry.file, entry.password);
      if (needsPassword(doc)) {
        if (files.length === 1) {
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
        progress((index + 1) / files.length);
        continue;
      }

      const stats = await compressPdfImages(doc, preset, reencodePdfJpeg, (p) =>
        progress(startFraction + p * span),
      );
      if (stats.recompressed === 0) {
        items.push({
          kind: 'compact',
          fileName: entry.file.name,
          beforeBytes: entry.file.size,
          stats,
        });
        continue;
      }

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
  }

  let zip: PdfOutput | undefined;
  if (packed.length >= 2) {
    const names = dedupeNames(packed.map((p) => p.name));
    const entries = await Promise.all(
      packed.map(async (p, idx) => ({
        name: names[idx],
        bytes: new Uint8Array(await p.blob.arrayBuffer()),
      })),
    );
    const bytes = buildStoredZip(entries);
    zip = {
      name: 'compressed-pdfs.zip',
      blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: ZIP_MIME }),
    };
  }

  return { items, zip };
});

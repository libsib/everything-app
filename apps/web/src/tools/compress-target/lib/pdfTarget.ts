/**
 * "Compress this PDF under N": re-encodes embedded JPEG & raster images and optimizes
 * PDF streams/structure across stronger passes (`PDF_TARGET_PASSES`) until the file fits,
 * keeping the smallest result.
 */
import { PDF_TARGET_PASSES } from '@everything/media/compress-target';
import {
  appendRasterizedPage,
  compressPdfImages,
  PDFDocument,
  savePdfBytes,
  type RasterizedPageInput,
  type ReencodeJpeg,
} from '@everything/pdf';

import { openPdf, pdfBlob } from '../../../lib/pdf';
import { stem } from '../../../lib/imageFiles';
import { needsPassword } from '../../../lib/pdfFiles';
import type { TargetResult } from './types';

const NO_SHRINK =
  'Could not shrink this PDF further — content streams, fonts, or images keep it above your target.';

export async function compressPdfToTarget(
  { file, targetBytes, password }: { file: File; targetBytes: number; password?: string },
  reencode: ReencodeJpeg,
  progress: (fraction: number) => void = () => {},
): Promise<TargetResult> {
  const name = `${stem(file.name)}-compressed.pdf`;
  const done = (bytes: Uint8Array | null, hitTarget: boolean, note?: string): TargetResult => ({
    kind: 'done',
    output: bytes ? { name, blob: pdfBlob(bytes) } : null,
    beforeBytes: file.size,
    afterBytes: bytes ? bytes.length : file.size,
    targetBytes,
    hitTarget,
    note,
  });

  let best: Uint8Array | null = null;
  for (const [i, pass] of PDF_TARGET_PASSES.entries()) {
    // Each pass starts from the original, so quality loss never stacks up.
    const doc = await openPdf(file, password);
    if (needsPassword(doc)) return doc;
    const stats = await compressPdfImages(doc, pass, reencode, (f) =>
      progress((i + f) / PDF_TARGET_PASSES.length),
    );

    const saved = await savePdfBytes(doc);
    if (!best || saved.length < best.length) best = saved;
    if (saved.length <= targetBytes) {
      progress(1);
      return done(saved, true);
    }

    if (stats.images === 0) {
      // No recompressible raster images — stronger image passes won't change anything further.
      progress(1);
      if (saved.length < file.size) {
        return done(
          saved,
          false,
          'Optimized PDF structure and streams, but remaining content kept it above the target.',
        );
      }
      return done(null, false, NO_SHRINK);
    }
  }

  progress(1);
  if (best && best.length < file.size) {
    return done(
      best,
      false,
      'Embedded images were compressed as far as practical, but remaining content kept the PDF above your target.',
    );
  }
  return done(null, false, NO_SHRINK);
}

/** Packs pre-rendered rasterized page JPEGs into a target-sized PDF inside the worker. */
export async function buildRasterPdfForTarget({
  fileName,
  beforeBytes,
  targetBytes,
  pages,
}: {
  fileName: string;
  beforeBytes: number;
  targetBytes: number;
  pages: RasterizedPageInput[];
}): Promise<TargetResult> {
  const doc = await PDFDocument.create();
  for (const page of pages) await appendRasterizedPage(doc, page);
  const bytes = await savePdfBytes(doc);
  const name = `${stem(fileName)}-compressed.pdf`;
  if (bytes.length >= beforeBytes) {
    return {
      kind: 'done',
      output: null,
      beforeBytes,
      afterBytes: beforeBytes,
      targetBytes,
      hitTarget: false,
      note: NO_SHRINK,
    };
  }
  const hitTarget = bytes.length <= targetBytes;
  return {
    kind: 'done',
    output: { name, blob: pdfBlob(bytes) },
    beforeBytes,
    afterBytes: bytes.length,
    targetBytes,
    hitTarget,
    note: hitTarget
      ? 'Flattened pages as images to fit under your target size.'
      : 'Flattened pages as images for maximum reduction, though the file stays above your target.',
  };
}

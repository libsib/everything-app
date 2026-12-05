/**
 * "Compress this PDF under N": re-encodes the embedded JPEG photos in stronger and stronger
 * passes (PDF_TARGET_PASSES, shared with the app) until the saved file fits, keeping the
 * smallest result. No DOM here: the JPEG re-encoder is injected, so bun tests run it too.
 */
import { PDF_TARGET_PASSES } from '@everything/media/compress-target';
import { compressPdfImages, savePdfBytes, type ReencodeJpeg } from '@everything/pdf';

import { needsPassword } from '../../../lib/pdfFiles';
import { openPdf, pdfBlob } from '../../../lib/pdf';
import { stem } from '../../../lib/imageFiles';
import type { TargetJob, TargetResult } from './types';

const NO_PHOTOS =
  'This PDF has no recompressible JPEG photos — text, vector graphics, or non-JPEG content keep it at its current size.';

export async function compressPdfToTarget(
  { file, targetBytes, password }: TargetJob,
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

    if (stats.images === 0) {
      // Nothing to re-encode: re-saving (object streams) is all that can help.
      const saved = await savePdfBytes(doc);
      progress(1);
      if (saved.length >= file.size) return done(null, false, NO_PHOTOS);
      const hit = saved.length <= targetBytes;
      return done(
        saved,
        hit,
        hit
          ? undefined
          : 'This PDF has no recompressible JPEG photos — text, vector graphics, or non-JPEG content kept it above the target.',
      );
    }

    if (stats.recompressed > 0 || !best) {
      const saved = await savePdfBytes(doc);
      if (!best || saved.length < best.length) best = saved;
      if (saved.length <= targetBytes) {
        progress(1);
        return done(saved, true);
      }
    }
  }

  progress(1);
  if (best && best.length < file.size) {
    return done(
      best,
      false,
      'Embedded JPEG photos were compressed as far as practical, but non-JPEG images, fonts, or text content kept the PDF above your target.',
    );
  }
  return done(
    null,
    false,
    'Could not shrink this PDF further — non-JPEG images, fonts, or text content keep it larger than the target.',
  );
}

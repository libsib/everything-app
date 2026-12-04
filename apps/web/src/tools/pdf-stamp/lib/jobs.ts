/** The Watermark & page numbers job. Tests call it directly. */
import { pdfOutputName } from '@everything/pdf';
import {
  drawPageNumbers,
  drawWatermark,
  type NumberOptions,
  type WatermarkOptions,
} from '@everything/pdf/stamp';

import {
  orNeedsPassword,
  readPdf,
  savePdfOutput,
  type PdfInput,
  type PdfJobResult,
  type PdfProgress,
} from '../../../lib/pdf';

export type StampJob =
  | { input: PdfInput; mode: 'watermark'; options: WatermarkOptions }
  | { input: PdfInput; mode: 'numbers'; options: NumberOptions };

export function runStampJob(
  job: StampJob,
  onProgress: (p: PdfProgress) => void = () => {},
): Promise<PdfJobResult> {
  return orNeedsPassword(async () => {
    const doc = await readPdf(job.input);
    if (job.mode === 'watermark') await drawWatermark(doc, job.options);
    else await drawPageNumbers(doc, job.options);
    const out = await savePdfOutput(
      doc,
      pdfOutputName(job.input.name, job.mode === 'watermark' ? 'watermarked' : 'numbered'),
    );
    onProgress(1);
    return { kind: 'files', files: [out] };
  });
}

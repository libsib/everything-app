/** The Rotate pages job. Tests call it directly. */
import {
  assertHasRotations,
  pdfOutputName,
  rotatePages,
  type PageRotations,
} from '@everything/pdf';

import {
  orNeedsPassword,
  readPdf,
  savePdfOutput,
  type PdfInput,
  type PdfJobResult,
  type PdfProgress,
} from '../../../lib/pdf';

export type RotateJob = { input: PdfInput; rotations: Record<number, number> };

export function runRotateJob(
  job: RotateJob,
  onProgress: (p: PdfProgress) => void = () => {},
): Promise<PdfJobResult> {
  const rotations: PageRotations = job.rotations;
  assertHasRotations(rotations);
  return orNeedsPassword(async () => {
    const doc = await readPdf(job.input);
    rotatePages(doc, rotations);
    const out = await savePdfOutput(doc, pdfOutputName(job.input.name, 'rotated'));
    onProgress(1);
    return { kind: 'files', files: [out] };
  });
}

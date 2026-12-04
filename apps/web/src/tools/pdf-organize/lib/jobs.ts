/** The Organize pages job. Tests call it directly. */
import { assertKeepsPages, organizePages, pdfOutputName } from '@everything/pdf';

import {
  orNeedsPassword,
  readPdf,
  savePdfOutput,
  type PdfInput,
  type PdfJobResult,
  type PdfProgress,
} from '../../../lib/pdf';

/** `order`: the source page (0-based) for each output page. */
export type OrganizeJob = { input: PdfInput; order: number[] };

export function runOrganizeJob(
  job: OrganizeJob,
  onProgress: (p: PdfProgress) => void = () => {},
): Promise<PdfJobResult> {
  assertKeepsPages(job.order);
  return orNeedsPassword(async () => {
    const src = await readPdf(job.input);
    const out = await savePdfOutput(
      await organizePages(src, job.order),
      pdfOutputName(job.input.name, 'organized'),
    );
    onProgress(1);
    return { kind: 'files', files: [out] };
  });
}

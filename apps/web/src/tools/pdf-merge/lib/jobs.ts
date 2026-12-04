/** The Merge PDFs job. The worker only wires it to messages; tests call it directly. */
import { mergePdfs, PdfPasswordError } from '@everything/pdf';

import {
  readPdf,
  savePdfOutput,
  type NeedsPassword,
  type PdfInput,
  type PdfJobResult,
  type PdfProgress,
} from '../../../lib/pdf';

export type MergeJob = { inputs: PdfInput[] };

export const MERGED_NAME = 'merged.pdf';

export async function runMergeJob(
  job: MergeJob,
  onProgress: (p: PdfProgress) => void = () => {},
): Promise<PdfJobResult> {
  // mergePdfs wraps load errors with the file name, so note a locked file on the way.
  const state: { locked: NeedsPassword | null } = { locked: null };
  try {
    const doc = await mergePdfs(
      job.inputs.map((input, index) => ({
        name: input.name,
        load: async () => {
          try {
            return await readPdf(input);
          } catch (e) {
            if (e instanceof PdfPasswordError) {
              state.locked = { kind: 'needs-password', index, wrongPassword: e.wrongPassword };
            }
            throw e;
          }
        },
      })),
      (done, total) => onProgress((done / total) * 0.9),
    );
    const output = await savePdfOutput(doc, MERGED_NAME);
    onProgress(1);
    return { kind: 'files', files: [output] };
  } catch (e) {
    if (state.locked) return state.locked;
    throw e;
  }
}

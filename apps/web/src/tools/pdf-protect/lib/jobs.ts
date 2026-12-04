/**
 * Lock / unlock PDF jobs: check the lock state, add a password (AES-256), remove one.
 * Encryption uses the browser's own `crypto.getRandomValues` (pages, workers and bun have it).
 */
import {
  encryptPdf,
  loadPdfBytes,
  PdfError,
  pdfLockStateOfBytes,
  pdfOutputName,
  type PdfLockState,
} from '@everything/pdf';

import {
  readPdf,
  savePdfOutput,
  type PdfFilesResult,
  type PdfInput,
  type PdfProgress,
} from '../../../lib/pdf';

export type ProtectJob =
  | { kind: 'inspect'; file: Blob }
  | { kind: 'lock'; input: PdfInput; newPassword: string }
  /** `input.password`: the current one; omit it for "restricted" (owner-only) PDFs. */
  | { kind: 'unlock'; input: PdfInput };

export type ProtectResult = { kind: 'lock-state'; state: PdfLockState } | PdfFilesResult;

export async function runProtectJob(
  job: ProtectJob,
  onProgress: (p: PdfProgress) => void = () => {},
): Promise<ProtectResult> {
  switch (job.kind) {
    case 'inspect': {
      const bytes = new Uint8Array(await job.file.arrayBuffer());
      return { kind: 'lock-state', state: await pdfLockStateOfBytes(bytes) };
    }
    case 'lock': {
      if (!job.newPassword) throw new PdfError('Enter a password.');
      // No password given: a restricted (owner-only) PDF still opens with the empty one.
      const doc = await readPdf({ ...job.input, password: undefined });
      encryptPdf(doc, job.newPassword);
      const out = await savePdfOutput(doc, pdfOutputName(job.input.name, 'locked'));
      onProgress(1);
      return { kind: 'files', files: [out] };
    }
    case 'unlock': {
      const bytes = new Uint8Array(await job.input.file.arrayBuffer());
      const doc = await loadPdfBytes(bytes, { password: job.input.password ?? '' });
      const out = await savePdfOutput(doc, pdfOutputName(job.input.name, 'unlocked'));
      onProgress(1);
      return { kind: 'files', files: [out] };
    }
  }
}

/// Opens the PDF (page count, password check) and draws the signature with `@everything/pdf/sign`.
import { savePdfBytes } from '@everything/pdf';
import { drawSignature, type SignOptions } from '@everything/pdf/sign';

import { isLocked, type PdfLocked } from '../../lib/pdfFiles';
import { openPdf, pdfBlob } from '../../lib/pdfJob';
import { serveWorkerJob } from '../../lib/workerJob';

export type SignJob =
  | { kind: 'inspect'; file: File; password?: string }
  | { kind: 'sign'; file: File; password?: string; options: SignOptions };

export type SignResult =
  PdfLocked | { kind: 'info'; pages: number } | { kind: 'signed'; blob: Blob };

serveWorkerJob<SignJob, SignResult>(async (job) => {
  const doc = await openPdf(job.file, job.password);
  if (isLocked(doc)) return doc;
  if (job.kind === 'inspect') return { kind: 'info', pages: doc.getPageCount() };
  await drawSignature(doc, job.options);
  return { kind: 'signed', blob: pdfBlob(await savePdfBytes(doc)) };
});

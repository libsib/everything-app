/**
 * The worker side of Edit PDF (no DOM, so bun runs it too). Saving takes up to two jobs:
 *  1. `edit` draws the annotations. Without redactions that's the result. With them it hands
 *     back the drawn PDF and the redacted pages, which the page renders with pdf.js.
 *  2. `redact` swaps those pages for the rendered images (`redactPages`).
 */
import { savePdfBytes } from '@everything/pdf';
import { applyEdits, redactPages, type Annotation, type EditImages } from '@everything/pdf/edit';
import { PDFDocument } from '@everything/pdf';

import { openPdf, pdfBlob, type NeedsPassword } from '../../../lib/pdf';
import { needsPassword } from '../../../lib/pdfFiles';

export type EditJob =
  | { kind: 'inspect'; file: Blob; password?: string }
  | {
      kind: 'edit';
      file: Blob;
      password?: string;
      annotations: Annotation[];
      images: EditImages;
    }
  | { kind: 'redact'; pdf: Uint8Array; pages: [number, Uint8Array][] };

export type EditResult =
  | NeedsPassword
  | { kind: 'info'; pages: number }
  | { kind: 'edited'; blob: Blob; replaced: number }
  | { kind: 'stage'; pdf: Uint8Array; redacted: number[]; replaced: number }
  | { kind: 'redacted'; blob: Blob };

export async function runEditJob(job: EditJob): Promise<EditResult> {
  if (job.kind === 'redact') {
    const doc = await PDFDocument.load(job.pdf);
    const out = await redactPages(doc, new Map(job.pages));
    return { kind: 'redacted', blob: pdfBlob(await savePdfBytes(out)) };
  }
  const doc = await openPdf(job.file, job.password);
  if (needsPassword(doc)) return doc;
  if (job.kind === 'inspect') return { kind: 'info', pages: doc.getPageCount() };
  const { replaced, redacted } = await applyEdits(doc, job.annotations, job.images);
  const bytes = await savePdfBytes(doc);
  if (redacted.length === 0) return { kind: 'edited', blob: pdfBlob(bytes), replaced };
  return { kind: 'stage', pdf: bytes, redacted, replaced };
}

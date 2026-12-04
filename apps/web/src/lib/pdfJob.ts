/**
 * Worker-side glue shared by the PDF tools: open a picked PDF (with an optional password)
 * and hand results back as Blobs. The PDF logic itself is in `@everything/pdf`.
 * Import this from workers only: it pulls in pdf-lib.
 */
import { loadPdfBytes, PDF_MIME, PdfPasswordError, type PDFDocument } from '@everything/pdf';

import type { PdfLocked } from './pdfFiles';

/** Loads a PDF from a File/Blob, or reports that it needs a password. */
export async function openPdf(file: Blob, password?: string): Promise<PDFDocument | PdfLocked> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    return await loadPdfBytes(bytes, password === undefined ? {} : { password });
  } catch (e) {
    if (e instanceof PdfPasswordError) return { kind: 'locked', wrongPassword: e.wrongPassword };
    throw e;
  }
}

/** Wraps saved PDF bytes for download. */
export const pdfBlob = (bytes: Uint8Array) =>
  new Blob([bytes as Uint8Array<ArrayBuffer>], { type: PDF_MIME });

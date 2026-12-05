/**
 * Glue between picked files and `@everything/pdf`, shared by the PDF tools' workers.
 * No DOM APIs (Blob is fine), so the bun tests run the same code as the workers.
 * It pulls in pdf-lib: import values from it in workers only (pages use `import type`).
 * The page-safe helpers are in `./pdfFiles`.
 */
import {
  loadPdfBytes,
  PDF_MIME,
  PdfPasswordError,
  savePdfBytes,
  type PDFDocument,
} from '@everything/pdf';

/** A PDF the user picked, with the password typed for it (only if it needed one). */
export type PdfInput = { file: Blob; name: string; password?: string };

/** One file a tool hands back for download. */
export type PdfOutput = { name: string; blob: Blob };

/**
 * Returned (instead of thrown) when input `index` needs a password, or the one given was
 * wrong. Errors only cross the worker boundary as a message, so this is how the page knows
 * to show the password prompt and run the job again.
 */
export type NeedsPassword = { kind: 'needs-password'; index: number; wrongPassword: boolean };

/** What most PDF jobs return: the files to download (plus a zip of them, if several). */
export type PdfFilesResult = { kind: 'files'; files: PdfOutput[]; zip?: PdfOutput };

export type PdfJobResult = PdfFilesResult | NeedsPassword;

/** Jobs report progress as a fraction 0..1. */
export type PdfProgress = number;

/** Reads and parses a picked PDF (with its password, if any). */
export async function readPdf(input: PdfInput): Promise<PDFDocument> {
  const bytes = new Uint8Array(await input.file.arrayBuffer());
  return loadPdfBytes(bytes, input.password === undefined ? {} : { password: input.password });
}

/**
 * Loads a PDF from a File/Blob, or returns `NeedsPassword` (input 0) when it needs a
 * password or the one given was wrong. Other errors (e.g. a damaged file) are thrown.
 */
export function openPdf(file: Blob, password?: string): Promise<PDFDocument | NeedsPassword> {
  return orNeedsPassword(() => readPdf({ file, name: '', password }));
}

/** Wraps saved PDF bytes for download. */
export function pdfBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: PDF_MIME });
}

/** Saves `doc` the way every tool does and wraps it as a download. */
export async function savePdfOutput(doc: PDFDocument, name: string): Promise<PdfOutput> {
  return { name, blob: pdfBlob(await savePdfBytes(doc)) };
}

/** Runs `fn`; a `PdfPasswordError` becomes a `NeedsPassword` for input `index`. */
export async function orNeedsPassword<T>(
  fn: () => Promise<T>,
  index = 0,
): Promise<T | NeedsPassword> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof PdfPasswordError) {
      return { kind: 'needs-password', index, wrongPassword: e.wrongPassword };
    }
    throw e;
  }
}

/**
 * Loading PDFs from bytes, with password handling. Apps wrap these with their own file IO
 * (e.g. mobile's `loadPdf(uri)` in `@/core/pdf`).
 */
import { PdfError, PdfPasswordError } from './errors';
import { EncryptedPDFError, PDFDocument } from './pdfLib';
import { stripEncryptionLeftovers } from './security';

/** pdf-lib keeps the whole file in JS memory; above this we warn the user. */
export const LARGE_PDF_BYTES = 150 * 1024 * 1024;

export const PDF_MIME = 'application/pdf';

/** True if pdf-lib failed because the file is encrypted or the password was wrong. */
export const isPasswordFailure = (e: unknown) =>
  e instanceof EncryptedPDFError || (e instanceof Error && /password/i.test(e.message));

/** Opens an encrypted PDF with `password` and drops the leftover encryption objects. */
export async function loadPdfWithPassword(
  bytes: Uint8Array,
  password: string,
): Promise<PDFDocument> {
  const doc = await PDFDocument.load(bytes, { password });
  stripEncryptionLeftovers(doc);
  return doc;
}

/**
 * Loads a PDF from bytes. Encrypted files are opened with `password`; when none is given we
 * try an empty one, which opens "owner-password only" PDFs (restricted printing/copying).
 * Throws `PdfPasswordError` when a password is needed or wrong.
 */
export async function loadPdfBytes(
  bytes: Uint8Array,
  options: { password?: string } = {},
): Promise<PDFDocument> {
  try {
    if (options.password !== undefined) return await loadPdfWithPassword(bytes, options.password);
    return await PDFDocument.load(bytes);
  } catch (e) {
    if (options.password === undefined && e instanceof EncryptedPDFError) {
      try {
        return await loadPdfWithPassword(bytes, '');
      } catch (inner) {
        if (isPasswordFailure(inner)) throw new PdfPasswordError(false);
      }
    } else if (options.password !== undefined && isPasswordFailure(e)) {
      throw new PdfPasswordError(true);
    }
    throw new PdfError('Could not read this PDF. It may be damaged.');
  }
}

export type PdfLockState = 'none' | 'restricted' | 'password';

/**
 * `none`: not encrypted. `restricted`: encrypted with an owner password only (opens without
 * a password, but printing/copying may be blocked). `password`: needs a password to open.
 */
export async function pdfLockStateOfBytes(bytes: Uint8Array): Promise<PdfLockState> {
  try {
    await PDFDocument.load(bytes);
    return 'none';
  } catch (e) {
    if (!(e instanceof EncryptedPDFError)) {
      throw new PdfError('Could not read this PDF. It may be damaged.');
    }
  }
  try {
    await PDFDocument.load(bytes, { password: '' });
    return 'restricted';
  } catch (e) {
    if (isPasswordFailure(e)) return 'password';
    throw new PdfError('Could not read this PDF. It may be damaged.');
  }
}

/** Saves a document the way every tool does (object streams on, smaller files). */
export function savePdfBytes(doc: PDFDocument): Promise<Uint8Array> {
  return doc.save({ useObjectStreams: true });
}

/**
 * Shared PDF helpers. Features import PDF functionality from here (or from '@everything/pdf'
 * and its subpaths), never from '@cantoo/pdf-lib' directly. pdf-lib and every pure PDF
 * transform live in packages/pdf; this folder adds the device side: reading/writing files
 * by uri, the expo-crypto polyfill for encryption, thumbnails and the preview hook.
 */
// Installs the crypto.getRandomValues polyfill that pdf-lib's encrypt() needs.
import './security';

import { File } from 'expo-file-system';
import {
  loadPdfBytes,
  pdfLockStateOfBytes,
  savePdfBytes,
  type PdfLockState,
  type PDFDocument,
} from '@everything/pdf';

import { writeOutput, type OutputFile } from '../media/output';

export * from '@everything/pdf';
export * from './compress';
export * from './thumbnails';
export * from './usePdfPreview';

/**
 * Loads a PDF from a file uri. Encrypted files are opened with `password`; when none is given
 * we try an empty one, which opens "owner-password only" PDFs (restricted printing/copying).
 * Throws `PdfPasswordError` when a password is needed or wrong.
 */
export async function loadPdf(
  uri: string,
  options: { password?: string } = {},
): Promise<PDFDocument> {
  return loadPdfBytes(await new File(uri).bytes(), options);
}

/**
 * `none`: not encrypted. `restricted`: encrypted with an owner password only (opens without
 * a password, but printing/copying may be blocked). `password`: needs a password to open.
 */
export async function pdfLockState(uri: string): Promise<PdfLockState> {
  return pdfLockStateOfBytes(await new File(uri).bytes());
}

/** Writes an unlocked copy of an encrypted PDF so native renderers (thumbnails) can read it. */
export async function writeUnlockedCopy(
  uri: string,
  name: string,
  password: string,
): Promise<OutputFile> {
  const doc = await loadPdf(uri, { password });
  return savePdf(doc, name);
}

export async function savePdf(doc: PDFDocument, fileName: string): Promise<OutputFile> {
  const bytes = await savePdfBytes(doc);
  return writeOutput(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`, bytes);
}

export function errorMessage(e: unknown, fallback = 'Something went wrong'): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

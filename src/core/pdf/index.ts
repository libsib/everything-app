/**
 * Shared PDF helpers. Features import PDF functionality from here,
 * never from '@cantoo/pdf-lib' directly, so the library can be swapped in one place.
 */
import {
  degrees,
  EncryptedPDFError,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  rgb,
  StandardFonts,
} from '@cantoo/pdf-lib';
import { File } from 'expo-file-system';

import { writeOutput, type OutputFile } from '../media/output';

export {
  degrees,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  rgb,
  StandardFonts,
};
export * from './thumbnails';
export * from './usePdfPreview';

/** pdf-lib keeps the whole file in JS memory; above this we warn the user. */
export const LARGE_PDF_BYTES = 150 * 1024 * 1024;

export const PDF_MIME = 'application/pdf';

export class PdfError extends Error {}

export async function loadPdf(uri: string): Promise<PDFDocument> {
  const bytes = await new File(uri).bytes();
  try {
    return await PDFDocument.load(bytes);
  } catch (e) {
    if (e instanceof EncryptedPDFError) {
      throw new PdfError('This PDF is password-protected. Remove the password and try again.');
    }
    throw new PdfError('Could not read this PDF. It may be damaged.');
  }
}

export async function savePdf(doc: PDFDocument, fileName: string): Promise<OutputFile> {
  const bytes = await doc.save({ useObjectStreams: true });
  return writeOutput(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`, bytes);
}

export function errorMessage(e: unknown, fallback = 'Something went wrong'): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

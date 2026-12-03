/**
 * Shared PDF helpers. Features import PDF functionality from here,
 * never from '@cantoo/pdf-lib' directly, so the library can be swapped in one place.
 */
import {
  decodePDFRawStream,
  degrees,
  EncryptedPDFError,
  PDFArray,
  PDFCheckBox,
  PDFContentStream,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFPage,
  PDFRadioGroup,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  PDFTextField,
  rgb,
  StandardFonts,
} from '@cantoo/pdf-lib';
import { File } from 'expo-file-system';

import { writeOutput, type OutputFile } from '../media/output';
import { stripEncryptionLeftovers } from './security';

export {
  decodePDFRawStream,
  degrees,
  PDFArray,
  PDFCheckBox,
  PDFContentStream,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFPage,
  PDFRadioGroup,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  PDFTextField,
  rgb,
  StandardFonts,
};
export * from './security';
export * from './thumbnails';
export * from './usePdfPreview';

/** pdf-lib keeps the whole file in JS memory; above this we warn the user. */
export const LARGE_PDF_BYTES = 150 * 1024 * 1024;

export const PDF_MIME = 'application/pdf';

export class PdfError extends Error {}

/** The PDF needs a password (or the one given was wrong). */
export class PdfPasswordError extends PdfError {
  constructor(readonly wrongPassword: boolean) {
    super(
      wrongPassword
        ? 'Wrong password. Try again.'
        : 'This PDF is password-protected. Remove its password with "Lock / unlock PDF" first.',
    );
  }
}

const isPasswordFailure = (e: unknown) =>
  e instanceof EncryptedPDFError || (e instanceof Error && /password/i.test(e.message));

async function loadWithPassword(bytes: Uint8Array, password: string): Promise<PDFDocument> {
  const doc = await PDFDocument.load(bytes, { password });
  stripEncryptionLeftovers(doc);
  return doc;
}

/**
 * Loads a PDF. Encrypted files are opened with `password`; when none is given we try an
 * empty one, which opens "owner-password only" PDFs (restricted printing/copying).
 * Throws `PdfPasswordError` when a password is needed or wrong.
 */
export async function loadPdf(
  uri: string,
  options: { password?: string } = {},
): Promise<PDFDocument> {
  const bytes = await new File(uri).bytes();
  try {
    if (options.password !== undefined) return await loadWithPassword(bytes, options.password);
    return await PDFDocument.load(bytes);
  } catch (e) {
    if (options.password === undefined && e instanceof EncryptedPDFError) {
      try {
        return await loadWithPassword(bytes, '');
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
export async function pdfLockState(uri: string): Promise<PdfLockState> {
  const bytes = await new File(uri).bytes();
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
  const bytes = await doc.save({ useObjectStreams: true });
  return writeOutput(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`, bytes);
}

export function errorMessage(e: unknown, fallback = 'Something went wrong'): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

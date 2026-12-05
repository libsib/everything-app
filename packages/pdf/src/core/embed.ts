import { PdfError } from './errors';
import type { PDFDocument, PDFImage } from './pdfLib';

/** 'png' / 'jpeg' from the file's first bytes, or null for anything else. */
export function imageKind(bytes: Uint8Array): 'png' | 'jpeg' | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpeg';
  return null;
}

/** Embeds a PNG or JPEG (detected from its bytes). Other formats must be converted first. */
export async function embedImageBytes(doc: PDFDocument, bytes: Uint8Array): Promise<PDFImage> {
  const kind = imageKind(bytes);
  try {
    if (kind === 'png') return await doc.embedPng(bytes);
    if (kind === 'jpeg') return await doc.embedJpg(bytes);
  } catch {
    // Fall through to the friendly error.
  }
  throw new PdfError('This image could not be read. Use a PNG or JPEG.');
}

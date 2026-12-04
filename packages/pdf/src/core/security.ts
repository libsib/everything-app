/**
 * Password support for PDFs. pdf-lib needs `crypto.getRandomValues` to encrypt. Browsers and
 * bun have it; React Native doesn't, so the mobile app installs a polyfill before calling
 * `encryptPdf` (see apps/mobile/src/core/pdf/security.ts).
 */
import { PDFDict, PDFName, PDFRawStream, type PDFDocument } from './pdfLib';

/**
 * After a password load pdf-lib drops `/Encrypt` from the trailer but keeps the old
 * encryption dictionary and cross-reference streams as loose objects. Other readers
 * then think the saved file is still encrypted, so remove them.
 */
export function stripEncryptionLeftovers(doc: PDFDocument): void {
  const N = PDFName.of;
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFDict ? obj : obj instanceof PDFRawStream ? obj.dict : null;
    if (!dict) continue;
    const isEncryptDict = dict.has(N('Filter')) && dict.has(N('O')) && dict.has(N('U'));
    const isXref = dict.get(N('Type')) === N('XRef');
    if (isEncryptDict || isXref) doc.context.delete(ref);
  }
}

/**
 * Encrypts the document (AES-256). The same password opens it and grants full rights.
 * Needs `globalThis.crypto.getRandomValues`.
 */
export function encryptPdf(doc: PDFDocument, password: string): void {
  doc.encrypt({ userPassword: password, ownerPassword: password, algorithm: 'AES-256' });
}

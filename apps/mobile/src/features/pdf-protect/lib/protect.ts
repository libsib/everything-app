import { baseName, type OutputFile, type PickedFile } from '@/core/media';
import { encryptPdf, loadPdf, PdfError, savePdf } from '@/core/pdf';

/** Saves a copy that needs `password` to open (AES-256). */
export async function lockPdf(file: PickedFile, password: string): Promise<OutputFile> {
  if (!password) throw new PdfError('Enter a password.');
  const doc = await loadPdf(file.uri);
  encryptPdf(doc, password);
  return savePdf(doc, `${baseName(file.name)}-locked.pdf`);
}

/** Saves a copy with no password or restrictions. Owner-only PDFs need no password (''). */
export async function unlockPdf(file: PickedFile, password: string): Promise<OutputFile> {
  const doc = await loadPdf(file.uri, { password });
  return savePdf(doc, `${baseName(file.name)}-unlocked.pdf`);
}

import { baseName, type OutputFile, type PickedFile } from '@/core/media';
import { degrees, loadPdf, PdfError, savePdf } from '@/core/pdf';

/** Applies clockwise page rotation deltas (0/90/180/270) and saves a new PDF. */
export async function rotatePdf(
  file: PickedFile,
  rotations: Readonly<Record<number, number>>,
): Promise<OutputFile> {
  const hasAny = Object.values(rotations).some((deg) => deg % 360 !== 0);
  if (!hasAny) {
    throw new PdfError('Tap a page or use "Rotate all" before saving.');
  }

  const doc = await loadPdf(file.uri);
  const pages = doc.getPages();
  for (const [i, page] of pages.entries()) {
    const delta = rotations[i] ?? 0;
    if (delta % 360 === 0) continue;
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + delta) % 360));
  }

  return savePdf(doc, `${baseName(file.name)}-rotated.pdf`);
}

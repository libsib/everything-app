import { PdfError } from './core/errors';
import { degrees, type PDFDocument } from './core/pdfLib';

/** Clockwise rotation deltas (0/90/180/270) by 0-based page index. */
export type PageRotations = Readonly<Record<number, number>>;

/** Throws unless at least one page actually turns. */
export function assertHasRotations(rotations: PageRotations): void {
  const hasAny = Object.values(rotations).some((deg) => deg % 360 !== 0);
  if (!hasAny) {
    throw new PdfError('Tap a page or use "Rotate all" before saving.');
  }
}

/** Applies clockwise page rotation deltas to `doc` in place. */
export function rotatePages(doc: PDFDocument, rotations: PageRotations): void {
  assertHasRotations(rotations);
  const pages = doc.getPages();
  for (const [i, page] of pages.entries()) {
    const delta = rotations[i] ?? 0;
    if (delta % 360 === 0) continue;
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + delta) % 360));
  }
}

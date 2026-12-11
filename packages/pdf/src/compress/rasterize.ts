/**
 * Helpers for "Flatten pages" (rasterized) PDF compression: preserves each page's displayed
 * point size and embeds rendered JPEGs one page at a time to keep memory flat.
 */
import type { PDFDocument, PDFPage } from '../core/pdfLib';
import type { RasterizedPageInput } from './presets';

/** Displayed width and height of `page` in PDF points, accounting for `/Rotate`. */
export function displayedPageSize(page: PDFPage): { widthPt: number; heightPt: number } {
  const { width, height } = page.getSize();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  return rot === 90 || rot === 270
    ? { widthPt: height, heightPt: width }
    : { widthPt: width, heightPt: height };
}

/** Appends a rasterized page JPEG to `doc` at its exact original point dimensions. */
export async function appendRasterizedPage(
  doc: PDFDocument,
  { widthPt, heightPt, jpeg }: RasterizedPageInput,
): Promise<void> {
  const embedded = await doc.embedJpg(jpeg);
  const page = doc.addPage([widthPt, heightPt]);
  page.drawImage(embedded, { x: 0, y: 0, width: widthPt, height: heightPt });
}

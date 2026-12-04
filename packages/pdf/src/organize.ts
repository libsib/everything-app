import { PdfError } from './core/errors';
import { PDFDocument } from './core/pdfLib';
import { assertKeepsPages } from './order';

export { assertKeepsPages, isReordered } from './order';

/**
 * Builds a new PDF whose pages are the source pages listed in `order` (0-based).
 * Reordering, duplicating and deleting are all expressed by that one list.
 */
export async function organizePages(
  src: PDFDocument,
  order: readonly number[],
): Promise<PDFDocument> {
  assertKeepsPages(order);
  const count = src.getPageCount();
  if (order.some((i) => !Number.isInteger(i) || i < 0 || i >= count)) {
    throw new PdfError('Page list is out of date. Choose the PDF again.');
  }

  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, [...order]);
  pages.forEach((p) => out.addPage(p));
  return out;
}

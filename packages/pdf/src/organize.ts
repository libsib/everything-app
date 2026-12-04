import { PdfError } from './core/errors';
import { PDFDocument } from './core/pdfLib';

/** True when `order` differs from the untouched 0..pageCount-1 sequence. */
export function isReordered(order: readonly number[], pageCount: number): boolean {
  return order.length !== pageCount || order.some((src, i) => src !== i);
}

/** Throws if `order` would produce an empty PDF. */
export function assertKeepsPages(order: readonly number[]): void {
  if (order.length === 0) {
    throw new PdfError('Keep at least one page.');
  }
}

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

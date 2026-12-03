import { baseName, type OutputFile, type PickedFile } from '@/core/media';
import { loadPdf, PDFDocument, PdfError, savePdf } from '@/core/pdf';

/** True when `order` differs from the untouched 0..pageCount-1 sequence. */
export function isReordered(order: readonly number[], pageCount: number): boolean {
  return order.length !== pageCount || order.some((src, i) => src !== i);
}

/**
 * Builds a new PDF whose pages are the source pages listed in `order` (0-based).
 * Reordering, duplicating and deleting are all expressed by that one list.
 */
export async function organizePdf(file: PickedFile, order: readonly number[]): Promise<OutputFile> {
  if (order.length === 0) {
    throw new PdfError('Keep at least one page.');
  }

  const src = await loadPdf(file.uri);
  const count = src.getPageCount();
  if (order.some((i) => !Number.isInteger(i) || i < 0 || i >= count)) {
    throw new PdfError('Page list is out of date. Choose the PDF again.');
  }

  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, [...order]);
  pages.forEach((p) => out.addPage(p));

  return savePdf(out, `${baseName(file.name)}-organized.pdf`);
}

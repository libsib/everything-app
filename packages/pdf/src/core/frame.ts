import { makeFrame, type PageFrame } from '../placement';
import type { PDFPage } from './pdfLib';

/** The page's visible box and rotation, for mapping visual positions with `visualToPage`. */
export function frameOf(page: PDFPage): PageFrame {
  return makeFrame(page.getCropBox(), page.getRotation().angle);
}

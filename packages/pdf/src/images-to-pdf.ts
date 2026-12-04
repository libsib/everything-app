/**
 * Page sizing and placement for "images to PDF". Images must already be JPEGs; shrinking and
 * converting them is platform-specific, so the app does that first (to `IMAGE_MAX_EDGE_PX`).
 */
import type { PDFDocument } from './core/pdfLib';

export type PageSize = 'fit' | 'a4';
export type Margin = 'none' | 'small';

// PDF units are points (1/72 inch). A4 = 210×297 mm.
const A4: [number, number] = [595.28, 841.89];
const MARGIN_PT: Record<Margin, number> = { none: 0, small: 24 };
/** ~A4 at 300 dpi — sharp when printed, without huge files. */
export const IMAGE_MAX_EDGE_PX = 2480;
/** JPEG quality (0..1) the app re-encodes images at before adding them. */
export const IMAGE_JPEG_QUALITY = 0.85;

/** Adds one page to `doc` showing `jpeg`, centred, scaled to fit inside the margins. */
export async function addImagePage(
  doc: PDFDocument,
  jpeg: Uint8Array,
  { pageSize, margin }: { pageSize: PageSize; margin: Margin },
): Promise<void> {
  const m = MARGIN_PT[margin];
  const embedded = await doc.embedJpg(jpeg);
  const landscape = embedded.width > embedded.height;

  // "fit": page matches the image's aspect ratio, long edge = A4 long edge.
  const [pw, ph] =
    pageSize === 'a4'
      ? landscape
        ? [A4[1], A4[0]]
        : A4
      : fitPage(embedded.width, embedded.height, A4[1]);

  const page = doc.addPage([pw, ph]);
  const scale = Math.min((pw - 2 * m) / embedded.width, (ph - 2 * m) / embedded.height);
  const w = embedded.width * scale;
  const h = embedded.height * scale;
  page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
}

function fitPage(w: number, h: number, longEdge: number): [number, number] {
  return w >= h ? [longEdge, (longEdge * h) / w] : [(longEdge * w) / h, longEdge];
}

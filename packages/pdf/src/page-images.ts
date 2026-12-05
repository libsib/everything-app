/**
 * PDF → images: the options, file names and render size every platform shares, so a page
 * exported on the phone and on the web gets the same name and size. No pdf-lib here (the
 * renderers are platform-specific: a native renderer on Android, pdf.js on the web).
 */

export type PageResolution = 'standard' | 'high';
export type PageImageFormat = 'jpeg' | 'png';

export const RES_OPTIONS = [
  { value: 'standard', label: 'Standard', hint: '1200px', maxWidth: 1200, quality: 85 },
  { value: 'high', label: 'High', hint: '2400px', maxWidth: 2400, quality: 92 },
] as const satisfies readonly {
  value: PageResolution;
  label: string;
  hint: string;
  maxWidth: number;
  /** JPEG quality, 0..100. */
  quality: number;
}[];

export const FORMAT_OPTIONS = [
  { value: 'jpeg', label: 'JPEG', hint: 'Smaller files' },
  { value: 'png', label: 'PNG', hint: 'Max quality' },
] as const satisfies readonly { value: PageImageFormat; label: string; hint: string }[];

export const PAGE_IMAGE_MIME: Record<PageImageFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
};

const EXT: Record<PageImageFormat, string> = { jpeg: 'jpg', png: 'png' };

export function resolutionOption(resolution: PageResolution) {
  return RES_OPTIONS.find((r) => r.value === resolution) ?? RES_OPTIONS[0];
}

/** "report" + page index 2 + png → "report-page-3.png". */
export function pageImageName(
  pdfBaseName: string,
  pageIndex: number,
  format: PageImageFormat,
): string {
  return `${pdfBaseName || 'document'}-page-${pageIndex + 1}.${EXT[format]}`;
}

/** Pages in document order, without duplicates or out-of-range indices. */
export function sortedPages(indices: Iterable<number>, pageCount: number): number[] {
  return [...new Set(indices)]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < pageCount)
    .sort((a, b) => a - b);
}

/**
 * Most browsers refuse canvases above ~16.7 M pixels (Safari) or 16384 px on a side; very
 * tall pages (receipts, posters) are scaled down to stay under both.
 */
export const MAX_CANVAS_PIXELS = 16_000_000;
export const MAX_CANVAS_SIDE = 16_384;

/**
 * Pixel size to render a `pageWidth`×`pageHeight` (PDF points, as displayed) page at, so
 * it is `maxWidth` pixels wide, unless that would make it too big to draw. `scale` is
 * pixels per point.
 */
export function pageRenderSize(
  pageWidth: number,
  pageHeight: number,
  maxWidth: number,
): { width: number; height: number; scale: number } {
  if (!(pageWidth > 0) || !(pageHeight > 0) || !(maxWidth > 0)) {
    throw new Error('This page has no size.');
  }
  let scale = maxWidth / pageWidth;
  scale = Math.min(scale, MAX_CANVAS_SIDE / pageHeight, MAX_CANVAS_SIDE / pageWidth);
  const area = pageWidth * pageHeight * scale * scale;
  if (area > MAX_CANVAS_PIXELS) scale *= Math.sqrt(MAX_CANVAS_PIXELS / area);
  return {
    width: Math.max(1, Math.round(pageWidth * scale)),
    height: Math.max(1, Math.round(pageHeight * scale)),
    scale,
  };
}

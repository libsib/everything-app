/**
 * Redaction boxes in pixels of a rendered page, rounded outwards so no partly covered pixel
 * row or column of the original survives at the edges. Pure, so bun tests it.
 */
import type { Annotation } from '@everything/pdf/edit/annotations';

const EPS = 1e-6;

export type PixelRect = { x: number; y: number; width: number; height: number };

export function redactionPixels(
  annotations: readonly Annotation[],
  page: number,
  width: number,
  height: number,
): PixelRect[] {
  return annotations
    .filter((a) => a.kind === 'redact' && a.page === page)
    .map(({ rect }) => {
      // EPS keeps float noise (150.00000000000003) from adding a pixel row.
      const x0 = Math.max(0, Math.floor(rect.x * width + EPS));
      const y0 = Math.max(0, Math.floor(rect.y * height + EPS));
      const x1 = Math.min(width, Math.ceil((rect.x + rect.width) * width - EPS));
      const y1 = Math.min(height, Math.ceil((rect.y + rect.height) * height - EPS));
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    });
}

/** Paints the redaction boxes of `page` solid black onto a rendered page. */
export function burnRedactions(
  ctx: Pick<CanvasRenderingContext2D, 'fillStyle' | 'fillRect'>,
  annotations: readonly Annotation[],
  page: number,
  width: number,
  height: number,
): void {
  ctx.fillStyle = '#000000';
  for (const r of redactionPixels(annotations, page, width, height)) {
    ctx.fillRect(r.x, r.y, r.width, r.height);
  }
}

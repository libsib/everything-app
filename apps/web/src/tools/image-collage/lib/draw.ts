/**
 * Draws a collage on a 2D canvas: background, then each photo center-cropped ("cover") into
 * its rounded cell. The page uses it for the preview and the worker for the export, with the
 * layout maths from @everything/media/image/collage, so both look the same.
 */
import {
  cellRect,
  coverSize,
  designScale,
  type Cell,
  type Rect,
} from '@everything/media/image/collage';

/** Where each cell goes on a width×height canvas, with its corner radius in canvas px. */
export function collageRects(
  cells: readonly Cell[],
  width: number,
  height: number,
  spacing: number,
  radius: number,
): { rect: Rect; radius: number }[] {
  const scale = designScale(width, height);
  const gap = spacing * scale;
  return cells.map((cell) => {
    const rect = cellRect(cell, width, height, gap);
    return { rect, radius: Math.min(radius * scale, rect.width / 2, rect.height / 2) };
  });
}

/** Where a srcW×srcH photo is drawn so it covers `rect`, centered (the overflow is clipped). */
export function coverPlacement(srcW: number, srcH: number, rect: Rect): Rect | null {
  const size = coverSize(srcW, srcH, rect.width, rect.height);
  if (!size) return null;
  return {
    left: rect.left + (rect.width - size.width) / 2,
    top: rect.top + (rect.height - size.height) / 2,
    width: size.width,
    height: size.height,
  };
}

export type CollagePhoto = { source: CanvasImageSource; width: number; height: number } | null;

export type CollageStyle = {
  /** Gap and corner radius in design units (see DESIGN_SHORT_EDGE). */
  spacing: number;
  radius: number;
  background: string;
};

type Ctx = Pick<
  OffscreenCanvasRenderingContext2D,
  'save' | 'restore' | 'beginPath' | 'roundRect' | 'clip' | 'fill' | 'fillRect' | 'drawImage'
> & { fillStyle: OffscreenCanvasRenderingContext2D['fillStyle'] };

export function drawCollage(
  ctx: Ctx,
  width: number,
  height: number,
  cells: readonly Cell[],
  photos: readonly CollagePhoto[],
  style: CollageStyle,
  /** Fill for cells without a photo yet (preview only). */
  emptyFill = '#e4e4e7',
): void {
  ctx.fillStyle = style.background;
  ctx.fillRect(0, 0, width, height);
  collageRects(cells, width, height, style.spacing, style.radius).forEach(({ rect, radius }, i) => {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rect.left, rect.top, rect.width, rect.height, radius);
    ctx.clip();
    const photo = photos[i];
    const at = photo ? coverPlacement(photo.width, photo.height, rect) : null;
    if (photo && at) {
      ctx.drawImage(photo.source, at.left, at.top, at.width, at.height);
    } else {
      ctx.fillStyle = emptyFill;
      ctx.fill();
    }
    ctx.restore();
  });
}

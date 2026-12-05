/**
 * Draws an edited image (rotate → flip → crop → scale) on a 2D canvas. The page uses it for
 * the live preview and the worker for the export, so both match exactly.
 */
import { orientedSize, type CropRect, type Transform } from '@everything/media/image/edit';

type Ctx = Pick<
  OffscreenCanvasRenderingContext2D,
  'save' | 'restore' | 'scale' | 'translate' | 'rotate' | 'drawImage'
>;

/**
 * Draws `source` (whose upright size is srcW×srcH; a smaller preview bitmap is fine) so the
 * `crop` (in rotated-image pixels) fills an outW×outH canvas.
 */
export function drawEdited(
  ctx: Ctx,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  transform: Transform,
  crop: CropRect,
  outW: number,
  outH: number,
): void {
  const o = orientedSize(srcW, srcH, transform.rotation);
  ctx.save();
  ctx.scale(outW / crop.width, outH / crop.height);
  ctx.translate(-crop.originX, -crop.originY);
  ctx.translate(o.width / 2, o.height / 2);
  ctx.scale(transform.flipH ? -1 : 1, transform.flipV ? -1 : 1);
  ctx.rotate((transform.rotation * Math.PI) / 180);
  ctx.drawImage(source, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();
}

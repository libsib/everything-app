/**
 * Draws one image per its resize placement (canvas-agnostic, so the worker and the on-page
 * preview share it and bun can test it). The planning maths is `planResize` in
 * @everything/media/image/resize, shared with the app.
 */
import type { Placement, Size } from '@everything/media/image/resize';

export { planResize, type ResizePlan, type ResizeSpec } from '@everything/media/image/resize';

/** The 2D calls `drawPlan` needs (OffscreenCanvas and DOM canvas both have them). */
export type DrawContext = {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect(x: number, y: number, w: number, h: number): void;
  drawImage(
    image: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): void;
};

/**
 * Draws `image` (of size `src`) per `placement`, everything scaled by `scale` (1 = export;
 * smaller for a preview). `background` fills letterbox bars (and transparency for JPEG).
 * `sourceScale` is the drawn image's size relative to `src` (< 1 for a downscaled preview).
 */
export function drawPlan(
  ctx: DrawContext,
  image: CanvasImageSource,
  src: Size,
  placement: Placement,
  scale: number,
  background: string | null,
  sourceScale = 1,
) {
  const { target } = placement;
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, target.width * scale, target.height * scale);
  }
  if (placement.kind === 'fill') {
    const c = placement.crop;
    ctx.drawImage(
      image,
      c.originX * sourceScale,
      c.originY * sourceScale,
      c.width * sourceScale,
      c.height * sourceScale,
      0,
      0,
      target.width * scale,
      target.height * scale,
    );
  } else {
    const r = placement.rect;
    ctx.drawImage(
      image,
      0,
      0,
      src.width * sourceScale,
      src.height * sourceScale,
      r.x * scale,
      r.y * scale,
      r.width * scale,
      r.height * scale,
    );
  }
}

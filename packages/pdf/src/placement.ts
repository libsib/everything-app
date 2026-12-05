/**
 * Placing things on a page preview, shared by the sign and edit tools on both apps. No
 * pdf-lib here, so pages (the website's main thread) can import it.
 *
 * Two spaces:
 *  - **Visual space**: the page as the reader sees it (after /Rotate), origin top-left, y down.
 *    Positions in the UI are page *fractions* (0..1) of it, so they don't depend on the
 *    preview's pixel size; multiply by the page size in points to lay things out.
 *  - **Page space**: the PDF's own user units (points), origin bottom-left of the MediaBox,
 *    before rotation. `visualToPage` maps a visual point there for drawing.
 */

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };

/** A page's visible box (CropBox, page space) and its clockwise rotation. */
export type PageFrame = {
  box: Rect;
  rotation: 0 | 90 | 180 | 270;
  /** Size as displayed (width/height swap for 90° and 270°). */
  width: number;
  height: number;
};

/** Builds a frame from a CropBox and a /Rotate angle (any multiple of 90, even negative). */
export function makeFrame(box: Rect, angle: number): PageFrame {
  const rotation = ((((Math.round(angle / 90) * 90) % 360) + 360) % 360) as PageFrame['rotation'];
  const sideways = rotation === 90 || rotation === 270;
  return {
    box,
    rotation,
    width: sideways ? box.height : box.width,
    height: sideways ? box.width : box.height,
  };
}

/** Maps a visual point (points from the top-left, y down) to page space. */
export function visualToPage(f: PageFrame, vx: number, vyTop: number): Point {
  const vy = f.height - vyTop;
  const { x, y, width: w, height: h } = f.box;
  switch (f.rotation) {
    case 90:
      return { x: x + w - vy, y: y + vx };
    case 180:
      return { x: x + w - vx, y: y + h - vy };
    case 270:
      return { x: x + vy, y: y + h - vx };
    default:
      return { x: x + vx, y: y + vy };
  }
}

/** Maps a visual rect (points) to the page-space rect it covers (axis-aligned either way). */
export function visualRectToPage(f: PageFrame, r: Rect): Rect {
  const a = visualToPage(f, r.x, r.y);
  const b = visualToPage(f, r.x + r.width, r.y + r.height);
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

// ---- Pointer and rect maths (page fractions) --------------------------------------------

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Where a pointer/touch is on a preview, as page fractions (clamped to the page). `box` is
 * the preview's position and size in the same units as the pointer (e.g. client pixels).
 */
export function pointOnPage(
  px: number,
  py: number,
  box: { left: number; top: number; width: number; height: number },
): Point {
  if (!(box.width > 0) || !(box.height > 0)) return { x: 0.5, y: 0.5 };
  return { x: clamp01((px - box.left) / box.width), y: clamp01((py - box.top) / box.height) };
}

/** Moves a centre by `step` page fractions per unit of `dx`/`dy`, kept on the page. */
export function nudged(centre: Point, dx: number, dy: number, step: number): Point {
  return { x: clamp01(centre.x + dx * step), y: clamp01(centre.y + dy * step) };
}

/** The rectangle spanned by a drag from `a` to `b` (either direction), clamped to the page. */
export function rectFromDrag(a: Point, b: Point): Rect {
  const x0 = clamp01(Math.min(a.x, b.x));
  const y0 = clamp01(Math.min(a.y, b.y));
  const x1 = clamp01(Math.max(a.x, b.x));
  const y1 = clamp01(Math.max(a.y, b.y));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** A `width`×`height` rect centred on `c`, shifted (not shrunk) to stay on the page. */
export function rectAround(c: Point, width: number, height: number): Rect {
  const w = Math.min(1, width);
  const h = Math.min(1, height);
  return {
    x: Math.max(0, Math.min(1 - w, c.x - w / 2)),
    y: Math.max(0, Math.min(1 - h, c.y - h / 2)),
    width: w,
    height: h,
  };
}

/** `r` moved by (dx, dy) page fractions, stopping at the page edges. */
export function moveRect(r: Rect, dx: number, dy: number): Rect {
  return {
    ...r,
    x: Math.max(0, Math.min(1 - r.width, r.x + dx)),
    y: Math.max(0, Math.min(1 - r.height, r.y + dy)),
  };
}

/** True if `p` is inside `r` (edges included, with an optional margin for fingers). */
export function rectContains(r: Rect, p: Point, margin = 0): boolean {
  return (
    p.x >= r.x - margin &&
    p.x <= r.x + r.width + margin &&
    p.y >= r.y - margin &&
    p.y <= r.y + r.height + margin
  );
}

/** Index of the topmost (last) rect under `p`, or -1. */
export function hitTest(rects: readonly Rect[], p: Point, margin = 0): number {
  for (let i = rects.length - 1; i >= 0; i--) {
    if (rectContains(rects[i], p, margin)) return i;
  }
  return -1;
}

/**
 * The largest rect with the image's aspect (`aspect` = height / width, in page units)
 * that fits inside `r`, centred in it. `pageAspect` (page height / width) converts between
 * fractions of width and of height.
 */
export function fitAspect(r: Rect, aspect: number, pageAspect: number): Rect {
  // In page units: width = r.width, height = r.height * pageAspect.
  const boxH = r.height * pageAspect;
  let w = r.width;
  let h = w * aspect;
  if (h > boxH) {
    h = boxH;
    w = h / aspect;
  }
  const fh = h / pageAspect;
  return { x: r.x + (r.width - w) / 2, y: r.y + (r.height - fh) / 2, width: w, height: fh };
}

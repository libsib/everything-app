/** Pure crop / rotate / flip / resize maths for the image editor (no platform code). */

export type Rotation = 0 | 90 | 180 | 270;

/** Applied in this order: rotate (clockwise), then flip. */
export type Transform = { rotation: Rotation; flipH: boolean; flipV: boolean };

export type CropRect = { originX: number; originY: number; width: number; height: number };

export type AspectOption = 'original' | '1:1' | '4:5' | '3:4' | '16:9' | '9:16';

export const ASPECT_OPTIONS: readonly { value: AspectOption; label: string; ratio?: number }[] = [
  { value: 'original', label: 'Original' },
  { value: '1:1', label: '1:1', ratio: 1 },
  { value: '4:5', label: '4:5', ratio: 4 / 5 },
  { value: '3:4', label: '3:4', ratio: 3 / 4 },
  { value: '16:9', label: '16:9', ratio: 16 / 9 },
  { value: '9:16', label: '9:16', ratio: 9 / 16 },
];

export const IDENTITY: Transform = { rotation: 0, flipH: false, flipV: false };

/**
 * Rotates a transform by ±90°. Since flips are applied after rotation, rotating an image
 * mirrored on one axis moves the mirror to the other axis (R90·Fh = Fv·R90).
 */
export function rotateBy(t: Transform, delta: 90 | -90): Transform {
  return {
    rotation: ((t.rotation + delta + 360) % 360) as Rotation,
    flipH: t.flipV,
    flipV: t.flipH,
  };
}

/** Size of the image after rotation (flips don't change it). */
export function orientedSize(width: number, height: number, rotation: Rotation) {
  return rotation % 180 === 0 ? { width, height } : { width: height, height: width };
}

/** Width / height of an aspect option, or undefined for "original" (no crop). */
export function aspectRatio(aspect: AspectOption): number | undefined {
  return ASPECT_OPTIONS.find((a) => a.value === aspect)?.ratio;
}

/** Largest centered rect with `ratio` (width / height) that fits in width×height. */
export function centeredCrop(width: number, height: number, ratio?: number): CropRect {
  if (!ratio || width <= 0 || height <= 0) return { originX: 0, originY: 0, width, height };
  let w = width;
  let h = height;
  if (width / height > ratio) w = Math.min(width, Math.max(1, Math.round(height * ratio)));
  else h = Math.min(height, Math.max(1, Math.round(width / ratio)));
  return {
    originX: Math.floor((width - w) / 2),
    originY: Math.floor((height - h) / 2),
    width: w,
    height: h,
  };
}

/** Crop rect in the coordinates of the rotated image. */
export function cropFor(
  width: number,
  height: number,
  transform: Transform,
  aspect: AspectOption,
): CropRect {
  const o = orientedSize(width, height, transform.rotation);
  return centeredCrop(o.width, o.height, aspectRatio(aspect));
}

// --- Free crop (drag a box over the image) -------------------------------

/** Which part of the crop box is dragged: the body ("move") or a corner / edge handle. */
export type CropHandle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

/** Smallest crop side, in image pixels. */
export const MIN_CROP_PX = 16;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Rounds a crop to whole pixels and keeps it inside width×height (at least 1×1). */
export function clampCrop(rect: CropRect, width: number, height: number): CropRect {
  const w = clamp(Math.round(rect.width), 1, Math.max(1, width));
  const h = clamp(Math.round(rect.height), 1, Math.max(1, height));
  return {
    originX: clamp(Math.round(rect.originX), 0, Math.max(0, width - w)),
    originY: clamp(Math.round(rect.originY), 0, Math.max(0, height - h)),
    width: w,
    height: h,
  };
}

/**
 * The crop after dragging `handle` by (dx, dy) image pixels, starting from `start`, inside a
 * width×height image. With `ratio` (width / height) a corner keeps the ratio, anchored at the
 * opposite corner, and edge handles do nothing. Never smaller than MIN_CROP_PX (or the image).
 */
export function dragCrop(
  start: CropRect,
  handle: CropHandle,
  dx: number,
  dy: number,
  width: number,
  height: number,
  ratio?: number,
): CropRect {
  const minW = Math.min(MIN_CROP_PX, width);
  const minH = Math.min(MIN_CROP_PX, height);
  let left = start.originX;
  let top = start.originY;
  let right = start.originX + start.width;
  let bottom = start.originY + start.height;

  if (handle === 'move') {
    const x = clamp(left + dx, 0, width - start.width);
    const y = clamp(top + dy, 0, height - start.height);
    return clampCrop({ ...start, originX: x, originY: y }, width, height);
  }

  const west = handle.includes('w');
  const east = handle.includes('e');
  const north = handle.includes('n');
  const south = handle.includes('s');

  if (ratio) {
    if (!(west || east) || !(north || south)) return start;
    const anchorX = west ? right : left;
    const anchorY = north ? bottom : top;
    const wantW = Math.abs((west ? left + dx : right + dx) - anchorX);
    const wantH = Math.abs((north ? top + dy : bottom + dy) - anchorY);
    const roomW = west ? anchorX : width - anchorX;
    const roomH = north ? anchorY : height - anchorY;
    const maxW = Math.min(roomW, roomH * ratio);
    const smallestW = Math.min(Math.max(minW, minH * ratio), maxW);
    const w = clamp(Math.max(wantW, wantH * ratio), smallestW, maxW);
    const h = w / ratio;
    return clampCrop(
      {
        originX: west ? anchorX - w : anchorX,
        originY: north ? anchorY - h : anchorY,
        width: w,
        height: h,
      },
      width,
      height,
    );
  }

  if (west) left = clamp(left + dx, 0, right - minW);
  if (east) right = clamp(right + dx, left + minW, width);
  if (north) top = clamp(top + dy, 0, bottom - minH);
  if (south) bottom = clamp(bottom + dy, top + minH, height);
  return clampCrop(
    { originX: left, originY: top, width: right - left, height: bottom - top },
    width,
    height,
  );
}

// --- Resize ---------------------------------------------------------------

/** Largest output side the editor allows (canvas limits on phones are around 16k). */
export const MAX_OUTPUT_PX = 8192;

/** Parses a typed width/height: a whole number 1..MAX_OUTPUT_PX, or null. */
export function parseDimension(raw: string): number | null {
  const s = raw.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= MAX_OUTPUT_PX ? n : null;
}

/** The other side for a new `width` (or `height`) that keeps the w×h aspect. At least 1. */
export function keepAspect(
  w: number,
  h: number,
  side: 'width' | 'height',
  value: number,
): { width: number; height: number } {
  if (w <= 0 || h <= 0) return { width: Math.max(1, value), height: Math.max(1, value) };
  return side === 'width'
    ? { width: value, height: Math.max(1, Math.round((value * h) / w)) }
    : { width: Math.max(1, Math.round((value * w) / h)), height: value };
}

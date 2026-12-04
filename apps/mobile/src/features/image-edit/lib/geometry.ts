/** Pure crop/rotate math — no native imports. */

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
  const ratio = ASPECT_OPTIONS.find((a) => a.value === aspect)?.ratio;
  return centeredCrop(o.width, o.height, ratio);
}

/**
 * Resize maths for the image-resize tool (no encoder here — the apps draw and encode):
 * pixel / percentage targets, the social-media size table and fit (letterbox) / fill
 * (centre-crop) placement. The social table lives in `image/social`, which `image/presets`
 * also reads for its WhatsApp and Instagram presets, so each size is defined once.
 */
import { MAX_OUTPUT_PX, keepAspect } from './edit';
import { centeredCropRect, type CropRect } from './presets';
import { socialSize, type SocialSizeId } from './social';

export * from './social';

export { MAX_OUTPUT_PX, parseDimension } from './edit';
export { BACKGROUNDS as LETTERBOX_COLORS } from './collage';

export type Size = { width: number; height: number };

export type ResizeMode = 'pixels' | 'percent' | 'social';

export const RESIZE_MODE_OPTIONS = [
  { value: 'pixels', label: 'Pixels', hint: 'Width × height' },
  { value: 'percent', label: 'Percent', hint: 'Scale' },
  { value: 'social', label: 'Social sizes', hint: 'Instagram, X…' },
] as const satisfies readonly { value: ResizeMode; label: string; hint: string }[];

/** How a preset with another aspect ratio is filled. */
export type FitMode = 'fit' | 'fill';

export const FIT_MODE_OPTIONS = [
  { value: 'fill', label: 'Fill', hint: 'Crop the edges' },
  { value: 'fit', label: 'Fit', hint: 'Add borders' },
] as const satisfies readonly { value: FitMode; label: string; hint: string }[];

export const PERCENT_OPTIONS = [25, 50, 75, 150, 200] as const;
export const MIN_PERCENT = 1;
export const MAX_PERCENT = 400;

/** Parses a typed percentage (whole or decimal, 1..400), or null. */
export function parsePercent(raw: string): number | null {
  const s = raw.trim();
  if (!s || s.length > 8) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= MIN_PERCENT && n <= MAX_PERCENT ? n : null;
}

/** Source scaled by `percent` (100 = same size), at least 1×1. */
export function percentSize(width: number, height: number, percent: number): Size {
  const k = percent / 100;
  return {
    width: Math.max(1, Math.round(width * k)),
    height: Math.max(1, Math.round(height * k)),
  };
}

/**
 * Output size for typed pixels. With `keepAspect`, a single side derives the other and two
 * sides make a box the image fits inside (no distortion). Without it, a missing side keeps
 * the source's. Null when nothing usable was typed.
 */
export function pixelSize(
  src: Size,
  width: number | null,
  height: number | null,
  keep: boolean,
): Size | null {
  if (width === null && height === null) return null;
  if (!keep) return { width: width ?? src.width, height: height ?? src.height };
  if (width !== null && height !== null) return containSize(src, { width, height });
  return width !== null
    ? keepAspect(src.width, src.height, 'width', width)
    : keepAspect(src.width, src.height, 'height', height as number);
}

/** Size that fits `maxEdge` on the long side, keeping the aspect ratio. Never upscales. */
export function fitLongEdge(width: number, height: number, maxEdge: number): Size {
  const long = Math.max(width, height);
  if (long <= maxEdge || long <= 0) return { width, height };
  const k = maxEdge / long;
  return {
    width: Math.max(1, Math.round(width * k)),
    height: Math.max(1, Math.round(height * k)),
  };
}

/** Largest size with the source's aspect that fits inside `box` (may upscale). */
export function containSize(src: Size, box: Size): Size {
  if (src.width <= 0 || src.height <= 0) return { ...box };
  const k = Math.min(box.width / src.width, box.height / src.height);
  return {
    width: Math.min(box.width, Math.max(1, Math.round(src.width * k))),
    height: Math.min(box.height, Math.max(1, Math.round(src.height * k))),
  };
}

/** True when both sides are within the limit browsers and phones can draw. */
export function sizeAllowed(size: Size): boolean {
  return (
    size.width >= 1 &&
    size.height >= 1 &&
    size.width <= MAX_OUTPUT_PX &&
    size.height <= MAX_OUTPUT_PX
  );
}

export type Rect = { x: number; y: number; width: number; height: number };

/** Letterbox: where the whole image sits, centred, inside a `target` canvas. */
export function fitRect(src: Size, target: Size): Rect {
  const inner = containSize(src, target);
  return {
    x: Math.floor((target.width - inner.width) / 2),
    y: Math.floor((target.height - inner.height) / 2),
    ...inner,
  };
}

/** How to draw one image onto a `target`-sized canvas. */
export type Placement =
  /** Crop `crop` out of the source and stretch it over the whole canvas. */
  | { kind: 'fill'; crop: CropRect; target: Size }
  /** Draw the whole source into `rect`; the rest of the canvas is `background`. */
  | { kind: 'fit'; rect: Rect; target: Size; letterboxed: boolean };

export function placeImage(src: Size, target: Size, mode: FitMode): Placement {
  if (mode === 'fill') {
    return {
      kind: 'fill',
      crop: centeredCropRect(src.width, src.height, target.width, target.height),
      target,
    };
  }
  const rect = fitRect(src, target);
  return {
    kind: 'fit',
    rect,
    target,
    letterboxed: rect.width !== target.width || rect.height !== target.height,
  };
}

/** Accepts "#RRGGBB" only (what the apps' colour swatches produce). */
export function isHexColor(value: string): boolean {
  if (value.length !== 7 || value[0] !== '#') return false;
  for (let i = 1; i < 7; i++) {
    const c = value.charCodeAt(i);
    const digit = c >= 48 && c <= 57;
    const lower = c >= 97 && c <= 102;
    const upper = c >= 65 && c <= 70;
    if (!digit && !lower && !upper) return false;
  }
  return true;
}

/** "trip.final.png" + 1080×1350 + ".jpg" → "trip.final-1080x1350.jpg". */
export function resizedName(name: string, size: Size, ext: string): string {
  const dot = name.lastIndexOf('.');
  const stem = (dot > 0 ? name.slice(0, dot) : name) || 'image';
  return `${stem}-${size.width}x${size.height}${ext}`;
}

// --- One image -----------------------------------------------------------------

export type ResizeSpec =
  | { mode: 'pixels'; width: number | null; height: number | null; keepAspect: boolean }
  | { mode: 'percent'; percent: number }
  | { mode: 'social'; sizeId: SocialSizeId; fit: FitMode; background: string };

export type ResizePlan =
  { ok: true; target: Size; placement: Placement } | { ok: false; message: string };

/** The output size and placement of one `src`-sized image, or why it can't be done. */
export function planResize(src: Size, spec: ResizeSpec): ResizePlan {
  let target: Size | null;
  let placement: Placement | null = null;
  if (spec.mode === 'social') {
    const s = socialSize(spec.sizeId);
    target = { width: s.width, height: s.height };
    placement = placeImage(src, target, spec.fit);
  } else {
    target =
      spec.mode === 'percent'
        ? percentSize(src.width, src.height, spec.percent)
        : pixelSize(src, spec.width, spec.height, spec.keepAspect);
  }
  if (!target) return { ok: false, message: 'Enter a width or a height.' };
  if (!sizeAllowed(target)) {
    return {
      ok: false,
      message: `${target.width}×${target.height} is too large (${MAX_OUTPUT_PX} px per side at most).`,
    };
  }
  return {
    ok: true,
    target,
    // Pixels and percent stretch the whole image over the new size.
    placement: placement ?? {
      kind: 'fit',
      rect: { x: 0, y: 0, ...target },
      target,
      letterboxed: false,
    },
  };
}

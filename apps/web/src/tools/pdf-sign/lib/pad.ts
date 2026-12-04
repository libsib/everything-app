/**
 * Signature-pad state as plain data: strokes of points in pad pixels, the shape
 * `@everything/pdf/sign` draws (the app's react-native-svg pad produces the same).
 */
import type { Point, Stroke } from '@everything/pdf/sign/signature';

/** Skip points closer than this (pad px) to keep paths small, like the app. */
export const MIN_STEP = 1.5;

/** Starts a new stroke at `p`. */
export function beginStroke(strokes: Stroke[], p: Point): Stroke[] {
  return [...strokes, [p]];
}

/**
 * Adds `p` to the last stroke unless it's within `MIN_STEP` of the previous point
 * (then the same array comes back, so React skips the render).
 */
export function extendStroke(strokes: Stroke[], p: Point): Stroke[] {
  const last = strokes[strokes.length - 1];
  const tail = last?.[last.length - 1];
  if (!last || !tail || Math.hypot(p.x - tail.x, p.y - tail.y) < MIN_STEP) return strokes;
  return [...strokes.slice(0, -1), [...last, p]];
}

/** Moves a custom placement centre by one nudge step, kept on the page (fractions 0..1). */
export function nudged(
  centre: { x: number; y: number },
  dx: number,
  dy: number,
  step: number,
): { x: number; y: number } {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  return { x: clamp01(centre.x + dx * step), y: clamp01(centre.y + dy * step) };
}

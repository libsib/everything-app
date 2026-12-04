/**
 * Search maths for "make this JPEG fit under N KB" (no encoder here — the app encodes).
 *
 * The search shrinks the long edge in steps until the lowest quality fits, then
 * binary-searches the JPEG quality at that edge for the largest file still under target.
 */

export const MIN_JPEG_QUALITY = 0.08;
export const MAX_JPEG_QUALITY = 0.95;
/** Quality used for the fixed-size presets (no size target). */
export const DIMENSION_JPEG_QUALITY = 0.92;
export const MIN_EDGE_PX = 48;
export const EDGE_STEP_FACTOR = 0.72;
export const BINARY_SEARCH_STEPS = 7;
export const MAX_EDGE_STEPS = 14;
/** Stop the quality search once the window is this narrow. */
export const QUALITY_EPSILON = 0.015;

/** Next (smaller) long edge to try, or null when it can't shrink any further. */
export function nextEdge(edge: number): number | null {
  if (edge <= MIN_EDGE_PX) return null;
  const next = Math.max(MIN_EDGE_PX, Math.floor(edge * EDGE_STEP_FACTOR));
  return next >= edge ? null : next;
}

/** Midpoint of the quality window, rounded to 3 decimals. */
export function midQuality(lo: number, hi: number): number {
  return Number(((lo + hi) / 2).toFixed(3));
}

/** Resize target that sets only the long edge (the other side follows the aspect ratio). */
export function longEdgeResize(
  width: number,
  height: number,
  edge: number,
): { width: number; height: null } | { width: null; height: number } {
  return width >= height ? { width: edge, height: null } : { width: null, height: edge };
}

/** Bytes for a KB target (1 KB = 1024 bytes). */
export function kbToBytes(kb: number): number {
  return Math.round(kb * 1024);
}

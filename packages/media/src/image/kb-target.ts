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

/** One encoded attempt. `size` is its byte length; the rest is up to the app (a uri, a Blob…). */
export type KbCandidate = { size: number };

/**
 * The platform's JPEG encoder, injected by the app: encode the source scaled so its long
 * edge is `edge` px (never upscaled; `edge` equal to the source's long edge = full size) at
 * `quality` 0..1. `discard` frees a candidate the search no longer needs (e.g. a temp file).
 */
export type KbEncoder<C extends KbCandidate> = {
  encode(edge: number, quality: number): Promise<C>;
  discard?(candidate: C): void;
};

export type KbSearchResult<C extends KbCandidate> = {
  /** The largest file under the target, or the smallest one tried when nothing fit. */
  candidate: C;
  metTarget: boolean;
};

/**
 * Finds the largest JPEG under `targetBytes`: shrinks the long edge (×EDGE_STEP_FACTOR) until
 * the lowest quality fits, then binary-searches the quality at that edge. If even the
 * smallest edge doesn't fit, returns the smallest file tried with `metTarget: false`.
 * Every candidate not returned is passed to `discard`. `onProgress` gets 0..~0.98.
 */
export async function searchKbTarget<C extends KbCandidate>(
  longEdge: number,
  targetBytes: number,
  encoder: KbEncoder<C>,
  onProgress: (fraction: number) => void = () => {},
): Promise<KbSearchResult<C>> {
  const discard = (c: C | null) => {
    if (c) encoder.discard?.(c);
  };
  /** Keeps the smaller of the two, discarding the other. */
  const smaller = (current: C | null, next: C): C => {
    if (!current) return next;
    if (next.size < current.size) {
      discard(current);
      return next;
    }
    discard(next);
    return current;
  };

  let best: C | null = null;
  let smallest: C | null = null;
  let edge = Math.max(1, Math.round(longEdge));

  try {
    for (let step = 0; step < MAX_EDGE_STEPS; step++) {
      if (step === 0) {
        const max = await encoder.encode(edge, MAX_JPEG_QUALITY);
        if (max.size <= targetBytes) {
          best = max;
          break;
        }
        smallest = smaller(smallest, max);
      }

      const min = await encoder.encode(edge, MIN_JPEG_QUALITY);
      if (min.size > targetBytes) {
        smallest = smaller(smallest, min);
        const next = nextEdge(edge);
        if (next === null) break;
        edge = next;
        onProgress(Math.min(0.6, (step + 1) * 0.08));
        continue;
      }

      if (step > 0) {
        const max = await encoder.encode(edge, MAX_JPEG_QUALITY);
        if (max.size <= targetBytes) {
          discard(min);
          best = max;
          break;
        }
        discard(max);
      }

      best = min;
      let lo = MIN_JPEG_QUALITY;
      let hi = MAX_JPEG_QUALITY;
      for (let iter = 0; iter < BINARY_SEARCH_STEPS; iter++) {
        if (hi - lo < QUALITY_EPSILON) break;
        const mid = midQuality(lo, hi);
        const cand = await encoder.encode(edge, mid);
        if (cand.size <= targetBytes) {
          discard(best);
          best = cand;
          lo = mid;
        } else {
          discard(cand);
          hi = mid;
        }
        onProgress(0.6 + ((iter + 1) / BINARY_SEARCH_STEPS) * 0.38);
      }
      break;
    }
  } catch (e) {
    discard(best);
    discard(smallest);
    throw e;
  }

  if (best) {
    discard(smallest);
    return { candidate: best, metTarget: true };
  }
  if (!smallest) throw new Error('Could not encode image');
  return { candidate: smallest, metTarget: false };
}

/** Selection math for the cutter timeline. All values in milliseconds. */

export type Selection = { startMs: number; endMs: number };

/** Shortest clip we allow. */
export const MIN_SELECTION_MS = 200;
export const RINGTONE_MS = 30_000;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Moves the start, keeping it at least MIN_SELECTION_MS before the end. */
export function withStart(sel: Selection, startMs: number): Selection {
  const max = Math.max(0, sel.endMs - MIN_SELECTION_MS);
  return { startMs: clamp(Math.round(startMs), 0, max), endMs: sel.endMs };
}

/** Moves the end, keeping it at least MIN_SELECTION_MS after the start and within the file. */
export function withEnd(sel: Selection, endMs: number, durationMs: number): Selection {
  const min = Math.min(durationMs, sel.startMs + MIN_SELECTION_MS);
  return { startMs: sel.startMs, endMs: clamp(Math.round(endMs), min, durationMs) };
}

export function fullSelection(durationMs: number): Selection {
  return { startMs: 0, endMs: Math.max(0, durationMs) };
}

/** First 30 seconds (or the whole file if shorter). */
export function ringtoneSelection(durationMs: number): Selection {
  return { startMs: 0, endMs: clamp(RINGTONE_MS, 0, Math.max(0, durationMs)) };
}

/** Timeline x (0..width) -> time, clamped to the file. */
export function xToMs(x: number, width: number, durationMs: number): number {
  if (width <= 0 || durationMs <= 0) return 0;
  return Math.round(clamp(x / width, 0, 1) * durationMs);
}

export function msToFraction(ms: number, durationMs: number): number {
  return durationMs > 0 ? clamp(ms / durationMs, 0, 1) : 0;
}

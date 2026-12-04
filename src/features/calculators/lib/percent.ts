export type PercentMode = 'of' | 'whatPercent' | 'change';

export type PercentResult =
  | { ok: true; value: number; direction?: 'increase' | 'decrease' | 'none' }
  | { ok: false; error: string };

/** X% of Y. */
export function percentOf(x: number, y: number): PercentResult {
  return { ok: true, value: (x / 100) * y };
}

/** X is what % of Y. */
export function whatPercent(x: number, y: number): PercentResult {
  if (y === 0) return { ok: false, error: 'Y can’t be zero' };
  return { ok: true, value: (x / y) * 100 };
}

/** % change from X to Y, measured against |X|. `value` is the magnitude; see `direction`. */
export function percentChange(from: number, to: number): PercentResult {
  if (from === 0) return { ok: false, error: 'Can’t compute a % change from zero' };
  const value = ((to - from) / Math.abs(from)) * 100;
  const direction = value > 0 ? 'increase' : value < 0 ? 'decrease' : 'none';
  return { ok: true, value: Math.abs(value), direction };
}

export function calculatePercent(mode: PercentMode, x: number, y: number): PercentResult {
  if (mode === 'of') return percentOf(x, y);
  if (mode === 'whatPercent') return whatPercent(x, y);
  return percentChange(x, y);
}

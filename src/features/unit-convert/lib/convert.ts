import type { Unit, UnitCategory } from './units';

export type ParseResult =
  { ok: true; value: number } | { ok: false; reason: 'empty' | 'invalid' | 'negative' };

const NUMBER_RE = /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/** Parses user input; accepts `,` as the decimal separator and ignores spaces. */
export function parseInput(text: string, allowNegative: boolean): ParseResult {
  const cleaned = text.replace(/\s+/g, '').replace(',', '.');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return { ok: false, reason: 'empty' };
  if (!NUMBER_RE.test(cleaned)) return { ok: false, reason: 'invalid' };
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return { ok: false, reason: 'invalid' };
  if (value < 0 && !allowNegative) return { ok: false, reason: 'negative' };
  return { ok: true, value };
}

/** Converts `value` between two units of a category; `null` when the result is meaningless. */
export function convert(
  value: number,
  from: Unit,
  to: Unit,
  category: UnitCategory,
): number | null {
  const base = from.toBase(value);
  if (!Number.isFinite(base)) return null;
  if (category.isValidBase && !category.isValidBase(base)) return null;
  if (from.id === to.id) return value;
  const result = to.fromBase(base);
  return Number.isFinite(result) ? result : null;
}

const SIG_DIGITS = 10;

/**
 * Locale-neutral formatting: up to 10 significant digits, trailing zeros trimmed,
 * exponential notation for very large or very small magnitudes.
 */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  // Rounding to 10 significant digits also hides float noise (0.1 + 0.2 → 0.3).
  const rounded = Number(value.toPrecision(SIG_DIGITS));
  if (rounded === 0) return '0';
  const abs = Math.abs(rounded);
  if (abs >= 1e15 || abs < 1e-6) {
    const [mantissa, exponent] = rounded.toExponential(SIG_DIGITS - 1).split('e');
    return `${mantissa.replace(/\.?0+$/, '')}e${exponent}`;
  }
  // Number#toString prints plain digits in this range and never pads zeros.
  return String(rounded);
}

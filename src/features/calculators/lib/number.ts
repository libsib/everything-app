/** Parsing and Indian-style (en-IN) formatting, done by hand so it never depends on Intl support. */

export type ParseReason = 'empty' | 'invalid' | 'negative' | 'zero' | 'tooLarge' | 'notInteger';
export type Parsed = { ok: true; value: number } | { ok: false; reason: ParseReason };

export type ParseOptions = {
  allowNegative?: boolean;
  allowZero?: boolean;
  integer?: boolean;
  /** Inclusive upper bound on the absolute value. */
  max?: number;
};

/** Largest amount we accept; keeps every result well inside safe float precision. */
export const MAX_AMOUNT = 1e13;

const NUMBER_RE = /^-?(\d+\.?\d*|\.\d+)$/;

/** Parses user input. Ignores spaces, ₹ and grouping commas ("1,00,000" → 100000). */
export function parseNumber(text: string, opts: ParseOptions = {}): Parsed {
  const { allowNegative = false, allowZero = true, integer = false, max = MAX_AMOUNT } = opts;
  const cleaned = text.replace(/[\s,₹]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return { ok: false, reason: 'empty' };
  if (!NUMBER_RE.test(cleaned)) return { ok: false, reason: 'invalid' };
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return { ok: false, reason: 'invalid' };
  if (value < 0 && !allowNegative) return { ok: false, reason: 'negative' };
  if (value === 0 && !allowZero) return { ok: false, reason: 'zero' };
  if (integer && !Number.isInteger(value)) return { ok: false, reason: 'notInteger' };
  if (Math.abs(value) > max) return { ok: false, reason: 'tooLarge' };
  return { ok: true, value };
}

/** User-facing message for a failed parse; `null` when valid or empty (nothing to show). */
export function parseError(p: Parsed, max = MAX_AMOUNT): string | null {
  if (p.ok) return null;
  switch (p.reason) {
    case 'empty':
      return null;
    case 'invalid':
      return 'Enter a valid number';
    case 'negative':
      return 'Must not be negative';
    case 'zero':
      return 'Must be greater than zero';
    case 'notInteger':
      return 'Enter a whole number';
    case 'tooLarge':
      return `Must be at most ${formatNumber(max, 2)}`;
  }
}

/** Inserts Indian digit grouping into a string of digits: 1234567 → 12,34,567. */
export function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

/**
 * Indian grouping with up to `maxDecimals` decimals (trailing zeros trimmed unless
 * `fixed`). Never returns NaN/Infinity text.
 */
export function formatNumber(value: number, maxDecimals = 2, fixed = false): string {
  if (!Number.isFinite(value)) return '—';
  const factor = 10 ** maxDecimals;
  const scaled = Math.round(Math.abs(value) * factor);
  if (scaled === 0) return fixed && maxDecimals > 0 ? `0.${'0'.repeat(maxDecimals)}` : '0';
  const intPart = Math.floor(scaled / factor);
  let frac = maxDecimals > 0 ? String(scaled - intPart * factor).padStart(maxDecimals, '0') : '';
  if (!fixed) frac = frac.replace(/0+$/, '');
  const body = groupIndian(String(intPart)) + (frac ? `.${frac}` : '');
  return value < 0 ? `-${body}` : body;
}

/** ₹ with Indian grouping and exactly two decimals: 123456.7 → ₹1,23,456.70. */
export function formatINR(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const s = formatNumber(value, 2, true);
  return s.startsWith('-') ? `-₹${s.slice(1)}` : `₹${s}`;
}

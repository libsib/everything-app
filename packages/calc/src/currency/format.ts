/** ISO 4217 currencies with no minor unit (used when Intl is unavailable). */
const ZERO_DECIMAL = new Set(['ISK', 'JPY', 'KRW', 'CLP', 'VND']);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fractionDigits(currency: string): number {
  return ZERO_DECIMAL.has(currency) ? 0 : 2;
}

function groupThousands(fixed: string): string {
  const [int, frac] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac === undefined ? grouped : `${grouped}.${frac}`;
}

/** Locale-free money format, e.g. "USD 1,234.50". */
export function formatMoneyFallback(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  return `${currency} ${sign}${groupThousands(Math.abs(value).toFixed(fractionDigits(currency)))}`;
}

/** Device-locale money format ("$1,234.50"), falling back if Intl can't do currencies. */
export function formatMoney(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '—';
  try {
    if (typeof Intl === 'object' && typeof Intl.NumberFormat === 'function') {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
    }
  } catch {
    // Unsupported currency or a partial Intl build — use the plain format below.
  }
  return formatMoneyFallback(value, currency);
}

/** A rate with 6 significant digits and no float noise, e.g. 0.0107541 → "0.0107541". */
export function formatRate(rate: number): string {
  if (!Number.isFinite(rate)) return '—';
  return String(Number(rate.toPrecision(6)));
}

/** Plain number for the amount field (used when swapping), e.g. 12.5 → "12.5". */
export function formatAmountInput(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '';
  return String(Number(value.toFixed(fractionDigits(currency))));
}

/** "2026-12-02" → "2 Dec 2026" (no Intl date support needed). */
export function formatRatesDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d || m > 12) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

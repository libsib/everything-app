/** ECB reference rates: units of each currency per 1 EUR (EUR itself is 1). */
export type Rates = { date: string; rates: Readonly<Record<string, number>> };

/**
 * Where the app and website fetch rates: Frankfurter serves the ECB reference rates
 * with no key. v2 is current; v1 is deprecated but kept as a fallback. Try them in
 * order and validate each response with `parseRates`. Nothing about the user is sent.
 */
export const RATES_SOURCES: readonly string[] = [
  'https://api.frankfurter.dev/v2/rates?base=EUR&providers=ECB',
  'https://api.frankfurter.dev/v1/latest?base=EUR',
];

/** Fewer than this many currencies means a truncated or wrong response. */
const MIN_CURRENCIES = 10;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CODE_RE = /^[A-Z]{3}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function finish(date: unknown, entries: [string, unknown][]): Rates | null {
  if (typeof date !== 'string' || !DATE_RE.test(date)) return null;
  const rates: Record<string, number> = { EUR: 1 };
  for (const [code, rate] of entries) {
    if (!CODE_RE.test(code) || !isRate(rate)) return null;
    rates[code] = rate;
  }
  if (rates.EUR !== 1 || Object.keys(rates).length < MIN_CURRENCIES) return null;
  return { date, rates };
}

/**
 * Validates a rates payload, returning `null` for anything malformed or partial.
 * Accepts Frankfurter v1 / our cache (`{ base, date, rates: { USD: 1.08 } }`) and
 * Frankfurter v2 (`[{ date, base, quote, rate }]`). The base must be EUR.
 */
export function parseRates(json: unknown): Rates | null {
  if (Array.isArray(json)) {
    let date = '';
    const entries: [string, unknown][] = [];
    for (const row of json) {
      if (!isRecord(row) || row.base !== 'EUR' || typeof row.quote !== 'string') return null;
      if (typeof row.date !== 'string' || !DATE_RE.test(row.date)) return null;
      if (row.date > date) date = row.date;
      entries.push([row.quote, row.rate]);
    }
    return finish(date, entries);
  }
  if (!isRecord(json) || json.base !== 'EUR' || !isRecord(json.rates)) return null;
  return finish(json.date, Object.entries(json.rates));
}

/** Units of `to` per 1 `from`, or `null` if either currency is unknown. */
export function crossRate(rates: Rates, from: string, to: string): number | null {
  const f = rates.rates[from];
  const t = rates.rates[to];
  if (f === undefined || t === undefined) return null;
  return from === to ? 1 : t / f;
}

export function convertAmount(
  amount: number,
  rates: Rates,
  from: string,
  to: string,
): number | null {
  const rate = crossRate(rates, from, to);
  if (rate === null) return null;
  const result = amount * rate;
  return Number.isFinite(result) ? result : null;
}

/** Currency codes in the rates, alphabetically. */
export function availableCodes(rates: Rates): string[] {
  return Object.keys(rates.rates).sort();
}

export type ParseResult = { ok: true; value: number } | { ok: false; reason: 'empty' | 'invalid' };

const NUMBER_RE = /^(\d+\.?\d*|\.\d+)$/;

/** Parses an amount; accepts `,` as the decimal separator and ignores spaces. */
export function parseAmount(text: string): ParseResult {
  const cleaned = text.replace(/\s+/g, '').replace(',', '.');
  if (cleaned === '' || cleaned === '.') return { ok: false, reason: 'empty' };
  if (!NUMBER_RE.test(cleaned)) return { ok: false, reason: 'invalid' };
  const value = Number(cleaned);
  return Number.isFinite(value) ? { ok: true, value } : { ok: false, reason: 'invalid' };
}

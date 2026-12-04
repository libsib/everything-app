/**
 * Rates for the web Currency converter: fetched from Frankfurter (ECB reference
 * rates, the same sources as the app) and cached in localStorage for offline use.
 * Validation and maths live in @everything/calc/currency. This is the only web tool
 * that uses the network; the request carries nothing about the user.
 *
 * `fetch` and the storage are passed in so test/currency-convert.check.ts can run this.
 */
import { formatRatesDate, parseRates, RATES_SOURCES, type Rates } from '@everything/calc/currency';

import type { KeyValueStore } from '../../../lib/storage';

export const CACHE_KEY = 'everything:currency-rates';
const TIMEOUT_MS = 10_000;

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;

/** Last saved rates, or null if there are none or they are unreadable. */
export function loadCachedRates(store: KeyValueStore | null): Rates | null {
  try {
    const raw = store?.getItem(CACHE_KEY);
    return raw ? parseRates(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveRates(store: KeyValueStore | null, rates: Rates): void {
  try {
    store?.setItem(CACHE_KEY, JSON.stringify({ base: 'EUR', ...rates }));
  } catch {
    // Full or blocked storage only costs offline support next time.
  }
}

async function fetchFrom(fetchFn: Fetch, url: string): Promise<Rates> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchFn(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rates = parseRates(await res.json());
    if (!rates) throw new Error('Unexpected rates response');
    return rates;
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches the latest rates (trying each source in turn) and caches them. */
export async function fetchLatestRates(
  fetchFn: Fetch,
  store: KeyValueStore | null,
): Promise<Rates> {
  let lastError: unknown = new Error('No rate sources');
  for (const url of RATES_SOURCES) {
    try {
      const rates = await fetchFrom(fetchFn, url);
      saveRates(store, rates);
      return rates;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

/** The line above the converter: where the rates come from and how fresh they are. */
export function ratesStatus(rates: Rates | null, loading: boolean, failed: boolean): string {
  if (rates) {
    const date = formatRatesDate(rates.date);
    return failed ? `Offline · saved rates from ${date}` : `ECB rates from ${date}`;
  }
  return loading ? 'Loading rates…' : 'No rates yet';
}

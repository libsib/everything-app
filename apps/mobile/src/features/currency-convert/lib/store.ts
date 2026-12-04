import { File, Paths } from 'expo-file-system';

import { parseRates, type Rates } from '@everything/calc/currency';

/**
 * Frankfurter serves the ECB reference rates with no key. v2 is current; v1 is
 * deprecated but kept as a fallback. Nothing about the user is sent.
 */
const SOURCES = [
  'https://api.frankfurter.dev/v2/rates?base=EUR&providers=ECB',
  'https://api.frankfurter.dev/v1/latest?base=EUR',
];
const TIMEOUT_MS = 10_000;

function cacheFile(): File {
  return new File(Paths.document, 'currency-rates.json');
}

/** Last saved rates, or `null` if there are none or they are unreadable. */
export async function loadCachedRates(): Promise<Rates | null> {
  try {
    const file = cacheFile();
    if (!file.exists) return null;
    return parseRates(JSON.parse(await file.text()));
  } catch {
    return null;
  }
}

async function saveRates(rates: Rates): Promise<void> {
  try {
    await cacheFile().write(JSON.stringify({ base: 'EUR', ...rates }));
  } catch {
    // A failed cache write only costs us offline support next time.
  }
}

async function fetchFrom(url: string): Promise<Rates> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rates = parseRates(await res.json());
    if (!rates) throw new Error('Unexpected rates response');
    return rates;
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches the latest rates (trying each source in turn) and caches them. */
export async function fetchLatestRates(): Promise<Rates> {
  let lastError: unknown;
  for (const url of SOURCES) {
    try {
      const rates = await fetchFrom(url);
      await saveRates(rates);
      return rates;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

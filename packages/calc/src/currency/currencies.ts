/** English names for the currencies the ECB publishes (plus a few common extras). */
const NAMES: Record<string, string> = {
  AED: 'UAE Dirham',
  AUD: 'Australian Dollar',
  BRL: 'Brazilian Real',
  CAD: 'Canadian Dollar',
  CHF: 'Swiss Franc',
  CNY: 'Chinese Yuan',
  CZK: 'Czech Koruna',
  DKK: 'Danish Krone',
  EUR: 'Euro',
  GBP: 'British Pound',
  HKD: 'Hong Kong Dollar',
  HUF: 'Hungarian Forint',
  IDR: 'Indonesian Rupiah',
  ILS: 'Israeli New Shekel',
  INR: 'Indian Rupee',
  ISK: 'Icelandic Króna',
  JPY: 'Japanese Yen',
  KRW: 'South Korean Won',
  MXN: 'Mexican Peso',
  MYR: 'Malaysian Ringgit',
  NOK: 'Norwegian Krone',
  NZD: 'New Zealand Dollar',
  PHP: 'Philippine Peso',
  PLN: 'Polish Złoty',
  RON: 'Romanian Leu',
  SAR: 'Saudi Riyal',
  SEK: 'Swedish Krona',
  SGD: 'Singapore Dollar',
  THB: 'Thai Baht',
  TRY: 'Turkish Lira',
  USD: 'US Dollar',
  ZAR: 'South African Rand',
};

/** Shown under the main result, in this order (the From currency is skipped). */
export const POPULAR = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY', 'CAD', 'AUD'] as const;

export const DEFAULT_FROM = 'INR';
export const DEFAULT_TO = 'USD';

export function currencyName(code: string): string {
  return NAMES[code] ?? code;
}

/**
 * Flag emoji for a currency. ISO 4217 codes start with the issuing country's
 * ISO 3166 code, so 'USD' → 'US' → 🇺🇸. EUR maps to the EU flag; supranational
 * and metal codes (X..) get none.
 */
export function currencyFlag(code: string): string {
  if (!/^[A-Z]{3}$/.test(code) || code.startsWith('X')) return '';
  const country = code === 'EUR' ? 'EU' : code.slice(0, 2);
  return String.fromCodePoint(...[...country].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/**
 * Self-checks for @everything/calc/currency. Run: bun run --cwd packages/calc test
 * Exits non-zero on the first failure.
 */
import {
  availableCodes,
  convertAmount,
  crossRate,
  currencyFlag,
  currencyName,
  formatAmountInput,
  formatMoneyFallback,
  formatRate,
  formatRatesDate,
  parseAmount,
  parseRates,
  RATES_SOURCES,
} from '../src/currency';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL ${name}`);
    process.exit(1);
  }
  passed++;
}

const RATES = {
  USD: 1.08,
  INR: 90,
  GBP: 0.85,
  JPY: 160,
  AUD: 1.6,
  CAD: 1.5,
  CHF: 0.95,
  SGD: 1.45,
  AED: 3.97,
  SEK: 11.5,
};

// v1 / cache shape
const v1 = parseRates({ base: 'EUR', date: '2026-12-02', rates: RATES });
check('parseRates v1', v1 !== null && v1.date === '2026-12-02' && v1.rates.EUR === 1);
check(
  'parseRates rejects non-EUR base',
  parseRates({ base: 'USD', date: '2026-12-02', rates: RATES }) === null,
);
check(
  'parseRates rejects bad date',
  parseRates({ base: 'EUR', date: 'yesterday', rates: RATES }) === null,
);
check(
  'parseRates rejects bad rate',
  parseRates({ base: 'EUR', date: '2026-12-02', rates: { ...RATES, USD: -1 } }) === null,
);
check(
  'parseRates rejects truncated payload',
  parseRates({ base: 'EUR', date: '2026-12-02', rates: { USD: 1.08 } }) === null,
);
check('parseRates rejects junk', parseRates('nope') === null && parseRates(null) === null);

// v2 shape: rows, newest date wins
const v2 = parseRates(
  Object.entries(RATES).map(([quote, rate], i) => ({
    date: i === 0 ? '2026-12-03' : '2026-12-02',
    base: 'EUR',
    quote,
    rate,
  })),
);
check('parseRates v2', v2 !== null && v2.date === '2026-12-03' && v2.rates.INR === 90);

const rates = v1!;
check('crossRate same currency', crossRate(rates, 'INR', 'INR') === 1);
check('crossRate EUR→USD', crossRate(rates, 'EUR', 'USD') === 1.08);
check('crossRate USD→INR', Math.abs(crossRate(rates, 'USD', 'INR')! - 90 / 1.08) < 1e-9);
check('crossRate unknown', crossRate(rates, 'USD', 'XYZ') === null);
check('convertAmount', Math.abs(convertAmount(108, rates, 'USD', 'EUR')! - 100) < 1e-9);
check(
  'availableCodes sorted, with EUR',
  availableCodes(rates)[0] === 'AED' && availableCodes(rates).includes('EUR'),
);

const a = parseAmount('1 234,5');
check('parseAmount spaces + comma', a.ok && a.value === 1234.5);
const e = parseAmount('');
check('parseAmount empty', !e.ok && e.reason === 'empty');
const bad = parseAmount('-5');
check('parseAmount invalid', !bad.ok && bad.reason === 'invalid');

check('formatMoneyFallback', formatMoneyFallback(1234.5, 'USD') === 'USD 1,234.50');
check('formatMoneyFallback zero-decimal', formatMoneyFallback(-1234.5, 'JPY') === 'JPY -1,235');
check('formatRate', formatRate(0.010754123) === '0.0107541');
check(
  'formatAmountInput',
  formatAmountInput(12.346, 'USD') === '12.35' && formatAmountInput(12.5, 'JPY') === '13',
);
check('formatRatesDate', formatRatesDate('2026-12-02') === '2 Dec 2026');
check('formatRatesDate passthrough', formatRatesDate('bad') === 'bad');

check('currencyName', currencyName('INR') === 'Indian Rupee' && currencyName('ZZZ') === 'ZZZ');
check(
  'currencyFlag',
  currencyFlag('USD') === '🇺🇸' && currencyFlag('EUR') === '🇪🇺' && currencyFlag('XAU') === '',
);

check(
  'RATES_SOURCES are HTTPS Frankfurter URLs with base EUR',
  RATES_SOURCES.length >= 1 &&
    RATES_SOURCES.every(
      (u) => u.startsWith('https://api.frankfurter.dev/') && u.includes('base=EUR'),
    ),
);

console.log(`currency: ${passed} checks passed`);

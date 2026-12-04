/**
 * Self-checks for the pure calculator lib (the repo has no test runner).
 * Run: bun src/features/calculators/lib/__tests__/calc.check.ts
 * Exits non-zero on the first failure.
 */
import {
  addMonths,
  calculateAge,
  type CivilDate,
  daysInMonth,
  parseDateFields,
  toDayNumber,
  weekday,
} from '../age';
import { calculateEmi, monthlyEmi } from '../emi';
import { calculateGst } from '../gst';
import { formatINR, formatNumber, groupIndian, parseError, parseNumber } from '../number';
import { calculatePercent, percentChange, whatPercent } from '../percent';
import { calculateSplit } from '../split';

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n     ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function near(actual: number, expected: number, tol = 0.005, label = '') {
  assert(
    Number.isFinite(actual) && Math.abs(actual - expected) <= tol,
    `${label} expected ${expected}, got ${actual}`,
  );
}

function eq<T>(actual: T, expected: T, label = '') {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  assert(a === b, `${label} expected ${b}, got ${a}`);
}

const d = (year: number, month: number, day: number): CivilDate => ({ year, month, day });

check('number: parse', () => {
  eq(parseNumber('1,00,000'), { ok: true, value: 100000 });
  eq(parseNumber(' ₹ 12.5 '), { ok: true, value: 12.5 });
  eq(parseNumber('.5'), { ok: true, value: 0.5 });
  eq(parseNumber(''), { ok: false, reason: 'empty' });
  eq(parseNumber('-'), { ok: false, reason: 'empty' });
  eq(parseNumber('1.2.3'), { ok: false, reason: 'invalid' });
  eq(parseNumber('1e5'), { ok: false, reason: 'invalid' });
  eq(parseNumber('abc'), { ok: false, reason: 'invalid' });
  eq(parseNumber('-3'), { ok: false, reason: 'negative' });
  eq(parseNumber('-3', { allowNegative: true }), { ok: true, value: -3 });
  eq(parseNumber('0', { allowZero: false }), { ok: false, reason: 'zero' });
  eq(parseNumber('2.5', { integer: true }), { ok: false, reason: 'notInteger' });
  eq(parseNumber('101', { max: 100 }), { ok: false, reason: 'tooLarge' });
  eq(parseNumber('9'.repeat(400)), { ok: false, reason: 'invalid' }); // Infinity
  assert(parseError(parseNumber('')) === null, 'empty shows no error');
  assert(parseError(parseNumber('x')) === 'Enter a valid number', 'invalid message');
});

check('number: Indian grouping and ₹ formatting', () => {
  eq(groupIndian('1'), '1');
  eq(groupIndian('123'), '123');
  eq(groupIndian('1234'), '1,234');
  eq(groupIndian('123456'), '1,23,456');
  eq(groupIndian('1234567'), '12,34,567');
  eq(groupIndian('1234567890'), '1,23,45,67,890');
  eq(formatINR(123456.7), '₹1,23,456.70');
  eq(formatINR(0), '₹0.00');
  eq(formatINR(-1500), '-₹1,500.00');
  eq(formatINR(0.999), '₹1.00');
  eq(formatINR(NaN), '—');
  eq(formatINR(Infinity), '—');
  eq(formatNumber(12.5), '12.5');
  eq(formatNumber(100000.004), '1,00,000');
  eq(formatNumber(-0.001), '0');
  eq(formatNumber(1 / 3, 4), '0.3333');
});

check('emi: known values', () => {
  // ₹1,00,000 at 10% for 12 months → ₹8,791.59 (standard bank-table value).
  near(monthlyEmi(100000, 10, 12), 8791.59, 0.005, 'emi 1L/10%/12m');
  // ₹10,00,000 at 8.5% for 20 years → ₹8,678.23.
  near(monthlyEmi(1000000, 8.5, 240), 8678.23, 0.005, 'emi 10L/8.5%/240m');
  const r = calculateEmi({ principal: 1000000, annualRate: 8.5, months: 240 });
  near(r.totalPayment, r.emi * 240, 0.01, 'total = emi × n');
  near(r.totalInterest, r.totalPayment - 1000000, 1e-6, 'interest = total − P');
  near(r.totalInterest, 1082775, 1, 'total interest');
});

check('emi: amortization summary', () => {
  const r = calculateEmi({ principal: 500000, annualRate: 9, months: 30 });
  eq(r.years.length, 3, 'year rows (12 + 12 + 6 months)');
  const paid = r.years.reduce((s, y) => s + y.principal, 0);
  const interest = r.years.reduce((s, y) => s + y.interest, 0);
  near(paid, 500000, 1e-6, 'principal repaid');
  near(interest, r.totalInterest, 1e-6, 'interest sums');
  eq(r.years[2].balance, 0, 'final balance');
  assert(r.years[0].interest > r.years[1].interest, 'interest declines');
  for (const y of r.years) near(y.principal + y.interest, r.emi * (y.year < 3 ? 12 : 6), 0.01);
});

check('emi: 0% rate and edge cases', () => {
  const r = calculateEmi({ principal: 120000, annualRate: 0, months: 12 });
  eq(r.emi, 10000, 'emi at 0%');
  eq(r.totalInterest, 0, 'no interest');
  eq(r.totalPayment, 120000);
  eq(r.years.length, 1);
  eq(monthlyEmi(0, 10, 12), 0, 'zero principal');
  eq(monthlyEmi(1000, 10, 0), 0, 'zero months');
  near(monthlyEmi(1200, 12, 1), 1212, 1e-9, 'single month');
  // Tiny rate must not blow up through (1+r)^n − 1 cancellation.
  // Interest ≈ P·r·(n+1)/2 = 120000 × 0.0001/1200 × 6.5 ≈ ₹0.065 over the loan.
  near(monthlyEmi(120000, 0.0001, 12), 10000.0054, 0.0001, 'tiny rate');
  const big = calculateEmi({ principal: 1e13, annualRate: 100, months: 600 });
  assert(Number.isFinite(big.emi) && Number.isFinite(big.totalPayment), 'max inputs finite');
});

check('gst: add (exclusive) and remove (inclusive)', () => {
  const add = calculateGst(1000, 18, 'add');
  near(add.net, 1000);
  near(add.gst, 180);
  near(add.cgst, 90);
  near(add.sgst, 90);
  near(add.gross, 1180);
  const rem = calculateGst(1180, 18, 'remove');
  near(rem.net, 1000);
  near(rem.gst, 180);
  near(rem.cgst, 90);
  near(rem.gross, 1180);
  const quarter = calculateGst(10000, 0.25, 'add');
  near(quarter.gst, 25);
  near(quarter.cgst, 12.5);
  const zero = calculateGst(500, 0, 'remove');
  eq(zero.gst, 0);
  eq(zero.net, 500);
  // Round trip: add then remove returns the original.
  const back = calculateGst(calculateGst(777.77, 28, 'add').gross, 28, 'remove');
  near(back.net, 777.77, 1e-9);
});

check('percent: three modes', () => {
  eq(calculatePercent('of', 18, 250), { ok: true, value: 45 });
  eq(calculatePercent('whatPercent', 45, 250), { ok: true, value: 18 });
  eq(whatPercent(5, 0).ok, false, 'divide by zero');
  eq(percentChange(80, 100), { ok: true, value: 25, direction: 'increase' });
  eq(percentChange(100, 80), { ok: true, value: 20, direction: 'decrease' });
  eq(percentChange(50, 50), { ok: true, value: 0, direction: 'none' });
  eq(percentChange(0, 10).ok, false, 'change from zero');
  // Negative base: −50 → −25 is an increase of 50%.
  eq(percentChange(-50, -25), { ok: true, value: 50, direction: 'increase' });
});

check('age: date parsing and validation', () => {
  eq(parseDateFields('', '', ''), { ok: false, error: null });
  eq(parseDateFields('1', '2', '19'), { ok: false, error: null }, 'incomplete year');
  eq(parseDateFields('29', '02', '2024'), { ok: true, date: d(2024, 2, 29) });
  eq(parseDateFields('29', '2', '2023').ok, false, '29 Feb in common year');
  eq(parseDateFields('31', '4', '2020').ok, false, '31 April');
  eq(parseDateFields('1', '13', '2020').ok, false, 'month 13');
  eq(parseDateFields('0', '1', '2020').ok, false, 'day 0');
  eq(parseDateFields('1', '1', '0999').ok, false, 'year too small');
  eq(parseDateFields('1a', '1', '2020').ok, false, 'non-digit');
  eq(daysInMonth(1900, 2), 28, '1900 not leap');
  eq(daysInMonth(2000, 2), 29, '2000 leap');
});

check('age: day numbers and weekdays', () => {
  eq(toDayNumber(d(1970, 1, 1)), 0);
  eq(toDayNumber(d(2000, 3, 1)) - toDayNumber(d(2000, 2, 28)), 2, 'leap 2000');
  eq(toDayNumber(d(1900, 3, 1)) - toDayNumber(d(1900, 2, 28)), 1, '1900 not leap');
  eq(weekday(d(1970, 1, 1)), 4, 'Thursday');
  eq(weekday(d(1947, 8, 15)), 5, 'Friday');
  eq(weekday(d(2000, 1, 1)), 6, 'Saturday');
  eq(weekday(d(1900, 1, 1)), 1, 'Monday (before epoch)');
  eq(addMonths(d(2023, 1, 31), 1), d(2023, 2, 28));
  eq(addMonths(d(2024, 1, 31), 1), d(2024, 2, 29));
  eq(addMonths(d(2023, 11, 30), 3), d(2024, 2, 29));
});

check('age: years/months/days across month ends and leap years', () => {
  const a = calculateAge(d(1990, 5, 15), d(2026, 12, 4));
  assert(a, 'age');
  eq([a.years, a.months, a.days], [36, 6, 19]);
  eq(a.totalDays, toDayNumber(d(2026, 12, 4)) - toDayNumber(d(1990, 5, 15)));
  eq(a.bornWeekday, 'Tuesday');
  eq(a.nextBirthday, d(2027, 5, 15));
  eq(a.nextAge, 37);
  eq(a.daysToNextBirthday, 162);

  // Month end: Jan 31 → Mar 1 (common year) is 1 month (to Feb 28) + 1 day.
  const m = calculateAge(d(2023, 1, 31), d(2023, 3, 1));
  assert(m, 'month end');
  eq([m.years, m.months, m.days, m.totalDays], [0, 1, 1, 29]);
  // Leap year: Jan 31 → Mar 1, 2024 is 1 month (to Feb 29) + 1 day.
  const l = calculateAge(d(2024, 1, 31), d(2024, 3, 1));
  assert(l, 'leap month end');
  eq([l.years, l.months, l.days, l.totalDays], [0, 1, 1, 30]);

  // Feb 29 birthday is observed on Feb 28 in common years.
  const leap = calculateAge(d(2000, 2, 29), d(2001, 2, 28));
  assert(leap, 'leapling');
  eq([leap.years, leap.months, leap.days], [1, 0, 0]);
  eq(leap.daysToNextBirthday, 0, 'birthday today');
  const before = calculateAge(d(2000, 2, 29), d(2023, 2, 27));
  assert(before, 'leapling before');
  eq([before.years, before.months], [22, 11]);
  eq(before.daysToNextBirthday, 1, 'Feb 28 next');
  const toLeap = calculateAge(d(2000, 2, 29), d(2023, 3, 1));
  assert(toLeap, 'leapling after');
  eq(toLeap.nextBirthday, d(2024, 2, 29), 'next is a real Feb 29');
  eq(toLeap.nextAge, 24);
});

check('age: edge cases', () => {
  eq(calculateAge(d(2027, 1, 1), d(2026, 12, 4)), null, 'dob in the future');
  const today = calculateAge(d(2026, 12, 4), d(2026, 12, 4));
  assert(today, 'born today');
  eq([today.years, today.months, today.days, today.totalDays], [0, 0, 0, 0]);
  eq(today.nextBirthday, d(2027, 12, 4), 'first birthday next year');
  eq(today.nextAge, 1);
  const bday = calculateAge(d(1990, 12, 4), d(2026, 12, 4));
  assert(bday, 'birthday today');
  eq([bday.years, bday.months, bday.days], [36, 0, 0]);
  eq(bday.daysToNextBirthday, 0);
  eq(bday.nextAge, 36);
  const eve = calculateAge(d(1990, 12, 31), d(2026, 12, 30));
  assert(eve, 'day before');
  eq([eve.years, eve.months, eve.days], [35, 11, 30]);
  eq(eve.daysToNextBirthday, 1);
});

check('split: tip, per person and round-up', () => {
  const s = calculateSplit({ total: 1000, tipPercent: 10, people: 3, roundUp: false });
  near(s.tip, 100);
  near(s.grandTotal, 1100);
  near(s.perPerson, 366.67);
  eq(s.extra, 0);
  const r = calculateSplit({ total: 1000, tipPercent: 10, people: 3, roundUp: true });
  eq(r.perPerson, 367);
  eq(r.collected, 1101);
  near(r.extra, 1);
  // An exact share must not round up because of float noise.
  const exact = calculateSplit({ total: 0.3, tipPercent: 0, people: 3, roundUp: true });
  eq(exact.perPerson, 1, 'ceil of 0.10');
  const whole = calculateSplit({ total: 300, tipPercent: 0, people: 3, roundUp: true });
  eq(whole.perPerson, 100, 'exact 100 stays 100');
  eq(whole.extra, 0);
  const one = calculateSplit({ total: 99.99, tipPercent: 0, people: 1, roundUp: false });
  near(one.perPerson, 99.99);
});

console.log(`\n${passed} checks passed`);

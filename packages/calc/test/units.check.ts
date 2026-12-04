/**
 * Self-checks for @everything/calc/units. Run: bun run --cwd packages/calc test
 * Exits non-zero on the first failure.
 */
import { CATEGORIES, convert, formatNumber, getCategory, getUnit, parseInput } from '../src/units';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL ${name}`);
    process.exit(1);
  }
  passed++;
}

function conv(categoryId: Parameters<typeof getCategory>[0], from: string, to: string, v: number) {
  const category = getCategory(categoryId);
  return convert(v, getUnit(category, from), getUnit(category, to), category);
}

check(
  'every category has its default units',
  CATEGORIES.every(
    (c) => c.units.some((u) => u.id === c.defaultFrom) && c.units.some((u) => u.id === c.defaultTo),
  ),
);
check('1 mi = 1.609344 km', formatNumber(conv('length', 'mi', 'km', 1)!) === '1.609344');
check('12 in = 1 ft', formatNumber(conv('length', 'in', 'ft', 12)!) === '1');
check('1 lb = 0.45359237 kg', formatNumber(conv('weight', 'lb', 'kg', 1)!) === '0.45359237');
check('100 °C = 212 °F', formatNumber(conv('temperature', 'c', 'f', 100)!) === '212');
check('-40 °C = -40 °F', formatNumber(conv('temperature', 'c', 'f', -40)!) === '-40');
check('below absolute zero is rejected', conv('temperature', 'c', 'k', -300) === null);
check(
  'round trip',
  formatNumber(conv('volume', 'l', 'ml', conv('volume', 'ml', 'l', 250)!)!) === '250',
);

check('formatNumber hides float noise', formatNumber(0.1 + 0.2) === '0.3');
check('formatNumber uses exponents for huge values', formatNumber(1e20) === '1e+20');
check('formatNumber non-finite', formatNumber(Infinity) === '—');

const p = parseInput('1,5', false);
check('parseInput accepts comma decimal', p.ok && p.value === 1.5);
const neg = parseInput('-3', false);
check('parseInput rejects negative when not allowed', !neg.ok && neg.reason === 'negative');
check('parseInput allows negative when allowed', parseInput('-3', true).ok);
const empty = parseInput('  ', true);
check('parseInput empty', !empty.ok && empty.reason === 'empty');
const bad = parseInput('1.2.3', true);
check('parseInput invalid', !bad.ok && bad.reason === 'invalid');

console.log(`units: ${passed} checks passed`);

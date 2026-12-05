/**
 * Self-checks for @everything/shared. Run: bun run --cwd packages/shared test
 * Exits non-zero on the first failure.
 */
import {
  concatBytes,
  equalBytes,
  formatBytes,
  formatDuration,
  formatTimestamp,
  fromBase64,
  parseTimestamp,
  percentSaved,
  toBase64,
  utf8Decode,
  utf8Encode,
} from '../src';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL ${name}`);
    process.exit(1);
  }
  passed++;
}

const samples = ['', 'hello', 'héllo wörld', 'नमस्ते', '😀 emoji', 'a'.repeat(10_000)];
for (const s of samples) {
  const bytes = utf8Encode(s);
  check(
    `utf8 matches TextEncoder: ${s.slice(0, 12)}`,
    equalBytes(bytes, new TextEncoder().encode(s)),
  );
  check(`utf8 round-trip: ${s.slice(0, 12)}`, utf8Decode(bytes) === s);
  check(
    `base64 matches Buffer: ${s.slice(0, 12)}`,
    toBase64(bytes) === Buffer.from(bytes).toString('base64'),
  );
  check(`base64 round-trip: ${s.slice(0, 12)}`, equalBytes(fromBase64(toBase64(bytes)), bytes));
}
check('base64 url-safe input', equalBytes(fromBase64('-_8'), Uint8Array.from([0xfb, 0xff])));
check(
  'concat',
  equalBytes(concatBytes(Uint8Array.of(1), Uint8Array.of(2, 3)), Uint8Array.of(1, 2, 3)),
);
check('formatBytes', formatBytes(0) === '0 B' && formatBytes(1536) === '1.5 KB');
check('formatDuration', formatDuration(61_000) === '1:01');
check('formatTimestamp', formatTimestamp(12_400) === '0:12.4');
check(
  'parseTimestamp',
  parseTimestamp('75') === 75_000 &&
    parseTimestamp(' 1:15.5 ') === 75_500 &&
    parseTimestamp('1:01:15') === 3_675_000 &&
    parseTimestamp('0,5') === 500 &&
    parseTimestamp(formatTimestamp(12_400)) === 12_400,
);
check(
  'parseTimestamp rejects junk',
  ['', 'abc', '1:75', '-3', '1::2', '1.5:00', '1:2:3:4'].every((t) => parseTimestamp(t) === null),
);
check('percentSaved', percentSaved(120, 18) === 85 && percentSaved(0, 1) === 0);

console.log(`${passed} checks passed`);

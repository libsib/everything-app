/**
 * Self-checks for @everything/shared. Run: bun run --cwd packages/shared test
 * Exits non-zero on the first failure.
 */
import {
  concatBytes,
  equalBytes,
  filterOutputHistory,
  formatBytes,
  formatDuration,
  formatTimestamp,
  fromBase64,
  parseOutputHistory,
  parseTimestamp,
  percentSaved,
  pruneOutputHistory,
  pushRecentId,
  REPO_URL,
  toBase64,
  togglePinnedId,
  upsertOutputHistory,
  utf8Decode,
  utf8Encode,
  type OutputHistoryEntry,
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

// Output history & prefs helpers
const DAY = 86_400_000;
const MB = 1024 * 1024;
const now = 1_700_000_000_000;

const parsedHistory = parseOutputHistory([
  null,
  {
    id: '',
    uri: 'file://bad',
    name: 'bad',
    size: 10,
    mimeType: 'text/plain',
    toolId: 't',
    createdAt: now,
  },
  {
    id: '1',
    uri: 'file://a.pdf',
    name: 'a.pdf',
    size: 2 * MB,
    mimeType: 'application/pdf',
    toolId: 'pdf-compress',
    createdAt: now - 10 * DAY,
  },
  {
    id: '2',
    uri: 'file://b.pdf',
    name: 'b.pdf',
    size: 3 * MB,
    mimeType: 'application/pdf',
    toolId: 'pdf-merge',
    createdAt: now - 2 * DAY,
  },
  {
    id: '3',
    uri: 'file://b.pdf',
    name: 'b-older.pdf',
    size: 3 * MB,
    mimeType: 'application/pdf',
    toolId: 'pdf-merge',
    createdAt: now - 5 * DAY,
  },
]);
check(
  'parseOutputHistory validates, sorts newest-first, dedupes by uri',
  parsedHistory.length === 2 && parsedHistory[0].id === '2' && parsedHistory[1].id === '1',
);

const extra: OutputHistoryEntry = {
  id: '4',
  uri: 'file://c.mp4',
  name: 'c.mp4',
  size: 60 * MB,
  mimeType: 'video/mp4',
  toolId: 'video-compress',
  createdAt: now,
};
const upserted = upsertOutputHistory(parsedHistory, extra);
check('upsertOutputHistory places newest first', upserted.length === 3 && upserted[0].id === '4');

const prunedAge = pruneOutputHistory(upserted, { maxDays: 7, maxMb: 0 }, now);
check(
  'pruneOutputHistory removes entries older than maxDays',
  prunedAge.kept.map((e) => e.id).join(',') === '4,2' &&
    prunedAge.removed.map((e) => e.id).join(',') === '1',
);

const prunedSize = pruneOutputHistory(
  [
    { ...extra, id: 'n1', uri: 'file://n1', size: 70 * MB, createdAt: now },
    { ...extra, id: 'n2', uri: 'file://n2', size: 40 * MB, createdAt: now - 1000 },
    { ...extra, id: 'n3', uri: 'file://n3', size: 20 * MB, createdAt: now - 2000 },
  ],
  { maxDays: 0, maxMb: 100 },
  now,
);
check(
  'pruneOutputHistory enforces maxMb while keeping newest entry',
  prunedSize.kept.map((e) => e.id).join(',') === 'n1,n3' &&
    prunedSize.removed.map((e) => e.id).join(',') === 'n2',
);

const oversizedFirst = pruneOutputHistory(
  [{ ...extra, id: 'big', uri: 'file://big', size: 150 * MB, createdAt: now }],
  { maxDays: 0, maxMb: 100 },
  now,
);
check(
  'pruneOutputHistory keeps newest single entry even if larger than cap',
  oversizedFirst.kept.length === 1 && oversizedFirst.removed.length === 0,
);

const filtered = filterOutputHistory(upserted, 'Compress PDF', {
  'pdf-compress': 'Compress PDF',
  'pdf-merge': 'Merge PDFs',
});
check('filterOutputHistory matches tool title', filtered.length === 1 && filtered[0].id === '1');
check('filterOutputHistory matches file name', filterOutputHistory(upserted, 'c.mp4').length === 1);

check(
  'togglePinnedId adds and removes',
  togglePinnedId(['a', 'b'], 'c').join(',') === 'a,b,c' &&
    togglePinnedId(['a', 'b'], 'a').join(',') === 'b',
);
check(
  'pushRecentId dedupes, prepends, and caps',
  pushRecentId(['a', 'b', 'c'], 'b', 2).join(',') === 'b,a' &&
    pushRecentId(['a', 'b', 'c', 'd', 'e', 'f'], 'g', 6).join(',') === 'g,a,b,c,d,e',
);
check('REPO_URL', REPO_URL === 'https://github.com/libsib/everything-app');

console.log(`${passed} checks passed`);

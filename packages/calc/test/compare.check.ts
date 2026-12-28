/**
 * Self-checks for compareTexts / diffWords. Run: bun run --cwd packages/calc test
 * Exits non-zero on the first failure.
 */
import { compareTexts, diffWords, splitLines } from '../src/text';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL ${name}`);
    process.exit(1);
  }
  passed++;
}

check('splitLines empty', splitLines('').length === 0);
check('splitLines CRLF', splitLines('a\r\nb\rc').join('|') === 'a|b|c');

const same = compareTexts('one\ntwo', 'one\r\ntwo');
check('identical across line endings', same.identical && same.exact);
check(
  'identical rows all same',
  same.rows.every((r) => r.kind === 'same'),
);

const empty = compareTexts('', '');
check('both empty identical', empty.identical && empty.rows.length === 0);

const added = compareTexts('a\nb', 'a\nb\nc');
check('added line', !added.identical && added.stats.added === 1 && added.stats.same === 2);
check('added row is last', added.rows[2]?.kind === 'added' && added.rows[2].right.no === 3);

const removed = compareTexts('a\nx\nb', 'a\nb');
check('removed line', removed.stats.removed === 1 && removed.rows[1]?.kind === 'removed');
check('removed keeps left no', removed.rows[1]?.left?.no === 2);

const changed = compareTexts('hello big world\nend', 'hello small world\nend');
const row = changed.rows[0];
check('changed pair', changed.stats.changed === 1 && row?.kind === 'change');
if (row?.kind === 'change') {
  const l = row.left.segments!.filter((s) => s.changed).map((s) => s.text);
  const r = row.right.segments!.filter((s) => s.changed).map((s) => s.text);
  check('word highlight left', l.join('') === 'big');
  check('word highlight right', r.join('') === 'small');
  check(
    'segments rebuild line',
    row.left.segments!.map((s) => s.text).join('') === 'hello big world',
  );
}

// Minimal edit: a moved block in the middle keeps the surrounding lines equal.
const mid = compareTexts('1\n2\n3\n4\n5\n6', '1\n2\nX\n4\n5\n6');
check('minimal middle change', mid.stats.same === 5 && mid.stats.changed === 1);
check('line numbers stay aligned', mid.rows[5]?.left?.no === 6 && mid.rows[5]?.right?.no === 6);

const interleaved = compareTexts('a\nb\nc\nd', 'b\nc\nd\ne');
check(
  'interleaved',
  interleaved.stats.same === 3 && interleaved.stats.removed === 1 && interleaved.stats.added === 1,
);

// Options
check('case differs by default', !compareTexts('Hello', 'hello').identical);
const ci = compareTexts('Hello', 'hello', { ignoreCase: true });
check('ignoreCase identical but not exact', ci.identical && !ci.exact);
check('whitespace differs by default', !compareTexts('a  b', 'a b ').identical);
check('ignoreWhitespace', compareTexts('  a \t b', 'a b', { ignoreWhitespace: true }).identical);
check(
  'ignoreWhitespace trailing newline',
  compareTexts('a\n\n', 'a', { ignoreWhitespace: true }).identical,
);
check('trailing newline counts by default', !compareTexts('a\n', 'a').identical);

const w = diffWords('The Quick fox', 'the quick fox!', { ignoreCase: true });
check(
  'diffWords ignoreCase only punctuation changes',
  w.right
    .filter((s) => s.changed)
    .map((s) => s.text)
    .join('') === '!',
);
check(
  'diffWords left unchanged',
  w.left.every((s) => !s.changed),
);

// Large, totally different input stays bounded and marks itself approximate.
const big1 = Array.from({ length: 3000 }, (_, i) => `left ${i}`).join('\n');
const big2 = Array.from({ length: 3000 }, (_, i) => `right ${i}`).join('\n');
const t0 = performance.now();
const big = compareTexts(big1, big2);
const ms = performance.now() - t0;
check('big diff approximate', big.approximate && !big.identical);
check('big diff paired', big.stats.changed === 3000);
check(`big diff fast (${ms.toFixed(0)} ms)`, ms < 5000);

// Large, mostly equal input is exact.
const lines = Array.from({ length: 20000 }, (_, i) => `line ${i}`);
const edited = [...lines];
edited[100] = 'edited';
edited.splice(15000, 1);
const near = compareTexts(lines.join('\n'), edited.join('\n'));
check(
  'big near-equal exact diff',
  !near.approximate && near.stats.changed === 1 && near.stats.removed === 1,
);

console.log(`compare: ${passed} checks passed`);

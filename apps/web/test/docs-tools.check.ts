/**
 * Self-checks for the document tools' pure helpers: recent-file eviction, accepted file
 * types, PDF search snippets and zoom steps. Run: bun run --cwd apps/web test
 */
import { acceptFor, kindIn } from '../src/lib/docs/files';
import { MAX_RECENT_BYTES, pruneRecent, recentKey, type RecentDoc } from '../src/lib/recentDocs';
import { findSnippet, stepZoom } from '../src/tools/pdf-viewer/lib/search';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL ${name}`);
    process.exit(1);
  }
  passed++;
}

const MB = 1024 * 1024;
const entry = (n: number, size: number): RecentDoc => ({
  key: `f${n}`,
  name: `f${n}.pdf`,
  kind: 'pdf',
  size,
  openedAt: n,
});

// Recents: newest first, at most 10 files, oldest evicted past the byte budget.
{
  const many = Array.from({ length: 12 }, (_, i) => entry(i, MB));
  const { kept, removed } = pruneRecent(many);
  check('recents keep 10 files', kept.length === 10);
  check('recents keep the newest', kept[0].key === 'f11' && kept[9].key === 'f2');
  check('recents evict the oldest', removed.map((r) => r.key).join() === 'f1,f0');
}
{
  const big = [entry(1, 90 * MB), entry(2, 90 * MB), entry(3, 90 * MB)];
  const { kept, removed } = pruneRecent(big);
  check('recents stay within the byte budget', kept.length === 2 && removed[0].key === 'f1');
  check('recents budget is 200 MB', kept.reduce((a, e) => a + e.size, 0) <= MAX_RECENT_BYTES);
}
check('recent key is name + size', recentKey({ name: 'a.pdf', size: 3 }) === 'a.pdf:3');

// File types.
check('accept for ebooks', acceptFor(['epub', 'cbz']) === '.epub,.cbz');
const file = (name: string, type = '') => new File(['x'], name, { type });
check('kindIn finds markdown', kindIn(file('notes.MD'), ['markdown', 'text']) === 'markdown');
check('kindIn rejects other kinds', kindIn(file('book.epub'), ['docx']) === null);
check(
  'kindIn falls back to the mime type',
  kindIn(file('data', 'text/csv'), ['sheet']) === 'sheet',
);

// PDF search.
check(
  'snippet finds text',
  findSnippet('Say hello brave new world', 'brave', 6) === '…hello brave new w…',
);
check('snippet is case-insensitive', findSnippet('Total: 42', 'total') === 'Total: 42');
check('snippet misses', findSnippet('abc', 'xyz') === null);
check('empty query matches nothing', findSnippet('abc', '') === null);

// Zoom.
check('zoom in from fit', stepZoom(1, 1) === 1.25);
check('zoom out from fit', stepZoom(1, -1) === 0.75);
check('zoom stops at the end', stepZoom(3, 1) === 3 && stepZoom(0.5, -1) === 0.5);

console.log(`docs-tools: ${passed} checks passed`);

/**
 * The web tool registry and the catalog's `web` platform must agree exactly, so the
 * site never shows "Works in browser" for a tool it can't run (or hides one it can).
 * Run: bun run --cwd apps/web test
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { getTool, tools } from '@everything/catalog';

import { matchesAccept, moveItem } from '../src/lib/files';
import { filterTools } from '../src/lib/search';
import { getWebTool, webToolIds } from '../src/tools/registry';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL ${name}`);
    process.exit(1);
  }
  passed++;
}

const catalogWeb = tools.filter((t) => t.platforms.includes('web')).map((t) => t.id);
const registry = [...webToolIds];

for (const id of registry) {
  check(`registry ${id} is a catalog tool`, getTool(id) !== undefined);
  check(`registry ${id} has 'web' in its catalog platforms`, catalogWeb.includes(id));
  check(
    `registry ${id} has src/tools/${id}/index.tsx`,
    existsSync(join(import.meta.dir, `../src/tools/${id}/index.tsx`)),
  );
  check(`getWebTool(${id}) finds it`, getWebTool(id) !== undefined);
}
for (const id of catalogWeb) {
  check(
    `catalog tool ${id} with "web" is in src/tools/registry.ts`,
    (registry as string[]).includes(id),
  );
}
check('getWebTool(unknown) is undefined', getWebTool('no-such-tool') === undefined);
check('getWebTool(prototype key) is undefined', getWebTool('toString') === undefined);

// The "Works in browser" filter on /tools.
check(
  'filterTools webOnly returns exactly the web tools',
  filterTools('', undefined, true)
    .map((t) => t.id)
    .join() === catalogWeb.join(),
);

// FileDrop's accept matching (drag and drop skips the picker's own filter).
const pdf = { name: 'Report.PDF', type: 'application/pdf' };
const png = { name: 'a.png', type: 'image/png' };
check('accept empty matches all', matchesAccept(pdf));
check('accept extension, any case', matchesAccept(pdf, '.pdf'));
check('accept mime', matchesAccept(pdf, 'application/pdf'));
check('accept wildcard', matchesAccept(png, 'image/*') && !matchesAccept(pdf, 'image/*'));
check('accept list', matchesAccept(png, '.pdf, image/*'));
check('moveItem', moveItem(['a', 'b', 'c'], 0, 2).join('') === 'bca');
check('moveItem out of range is a copy', moveItem(['a', 'b'], 0, 5).join('') === 'ab');

console.log(`web registry: ${passed} checks passed (${registry.length} web tools)`);

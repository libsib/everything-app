/**
 * Self-checks for @everything/catalog. Run: bun run --cwd packages/catalog test
 * Exits non-zero on the first failure.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  categories,
  getCategory,
  getTool,
  tools,
  toolsByCategory,
  type ToolCategory,
} from '../src';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL ${name}`);
    process.exit(1);
  }
  passed++;
}

const CATEGORY_IDS: readonly ToolCategory[] = ['general', 'docs', 'video', 'audio', 'pdf', 'image'];
const PLATFORMS = ['android', 'ios', 'web'];
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

check('has tools', tools.length > 0);
check('ids are unique', new Set(tools.map((t) => t.id)).size === tools.length);

for (const tool of tools) {
  check(`${tool.id}: id is kebab-case`, KEBAB.test(tool.id));
  check(`${tool.id}: category is valid`, CATEGORY_IDS.includes(tool.category));
  check(`${tool.id}: title is not empty`, tool.title.trim().length > 0);
  check(`${tool.id}: description is not empty`, tool.description.trim().length > 0);
  check(`${tool.id}: icon is not empty`, tool.icon.trim().length > 0);
  check(
    `${tool.id}: keywords are non-empty strings`,
    tool.keywords.every((kw) => kw.trim().length > 0),
  );
  check(`${tool.id}: has a platform`, tool.platforms.length > 0);
  check(
    `${tool.id}: platforms are valid and unique`,
    tool.platforms.every((p) => PLATFORMS.includes(p)) &&
      new Set(tool.platforms).size === tool.platforms.length,
  );
  check(`${tool.id}: getTool finds it`, getTool(tool.id) === tool);
}
check('getTool(unknown) is undefined', getTool('no-such-tool') === undefined);

check(
  'every category has metadata',
  CATEGORY_IDS.every((id) => getCategory(id)?.id === id),
);
check('category ids are unique', new Set(categories.map((c) => c.id)).size === categories.length);
check(
  'categories have labels and icons',
  categories.every((c) => c.label.trim().length > 0 && c.icon.trim().length > 0),
);
check('general shows as Utilities', getCategory('general').label === 'Utilities');

const grouped = toolsByCategory();
check(
  'toolsByCategory covers every tool once, in order',
  CATEGORY_IDS.every((id) => {
    const expected = tools.filter((t) => t.category === id);
    const got = grouped[id];
    return got.length === expected.length && got.every((t, i) => t === expected[i]);
  }),
);

// Every catalog tool needs a route file in the mobile app (and every route a catalog entry).
const routesDir = join(import.meta.dir, '../../../apps/mobile/src/app/tools');
if (existsSync(routesDir)) {
  const routes = new Set(
    readdirSync(routesDir)
      .filter((f) => f.endsWith('.tsx'))
      .map((f) => f.slice(0, -'.tsx'.length)),
  );
  for (const tool of tools) {
    check(`${tool.id}: has route apps/mobile/src/app/tools/${tool.id}.tsx`, routes.has(tool.id));
  }
  for (const route of routes) {
    check(`route ${route}.tsx has a catalog entry`, getTool(route) !== undefined);
  }
} else {
  console.log(`skip route check: ${routesDir} not found`);
}

console.log(`catalog: ${passed} checks passed (${tools.length} tools)`);

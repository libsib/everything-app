/**
 * Runs every `*.check.ts` in this folder, each in its own bun process.
 * Exits non-zero if any check file fails.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = import.meta.dir;
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.check.ts'))
  .sort();

let failed = 0;
for (const f of files) {
  console.log(`\n# ${f}`);
  const proc = Bun.spawnSync(['bun', join(dir, f)], { stdout: 'inherit', stderr: 'inherit' });
  if (proc.exitCode !== 0) failed++;
}

if (failed > 0) {
  console.error(`\n${failed} of ${files.length} check files failed`);
  process.exit(1);
}
console.log(`\nall ${files.length} check files passed`);

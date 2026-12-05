#!/usr/bin/env node
// Bumps "version" in apps/mobile/package.json (patch | minor | major).
// `npm version` can't be used: it chokes on bun's "workspace:*" dependencies.
const fs = require('node:fs');
const path = require('node:path');

const kind = process.argv[2];
if (!['patch', 'minor', 'major'].includes(kind)) {
  console.error('Usage: bump-version.js patch|minor|major');
  process.exit(1);
}
const file = path.join(__dirname, '..', 'package.json');
const text = fs.readFileSync(file, 'utf8');
const pkg = JSON.parse(text);
let [major, minor, patch] = pkg.version.split('.').map(Number);
if (kind === 'major') [major, minor, patch] = [major + 1, 0, 0];
if (kind === 'minor') [minor, patch] = [minor + 1, 0];
if (kind === 'patch') patch += 1;
const next = `${major}.${minor}.${patch}`;
fs.writeFileSync(file, text.replace(`"version": "${pkg.version}"`, `"version": "${next}"`));
console.log(`v${next}`);

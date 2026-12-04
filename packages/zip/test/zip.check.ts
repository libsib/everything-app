/**
 * Self-checks for @everything/zip. Run: bun run --cwd packages/zip test
 * Exits non-zero on the first failure.
 */
import { zipSync } from 'fflate';

import {
  buildStoredZip,
  dedupeNames,
  extractItem,
  MAX_ENTRY_BYTES,
  readZipIndex,
  safeEntryPath,
  streamZip,
  toArchiveFileName,
  ZipError,
  type ByteSource,
  type ZipItem,
  type ZipSource,
} from '../src';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL ${name}`);
    process.exit(1);
  }
  passed++;
}

function equal(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

function memSource(bytes: Uint8Array): ByteSource {
  return {
    size: bytes.length,
    read: async (offset, length) => bytes.slice(offset, offset + length),
  };
}

async function extract(zip: Uint8Array, item: ZipItem): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  await extractItem(memSource(zip), item, async (c) => void chunks.push(c.slice()));
  return concat(chunks);
}

async function rejects(job: () => Promise<unknown>, match: RegExp): Promise<boolean> {
  try {
    await job();
    return false;
  } catch (e) {
    return e instanceof ZipError && match.test(e.message);
  }
}

/** Points at the first central-directory record so tests can forge header fields. */
function centralRecord(zip: Uint8Array): DataView {
  for (let i = zip.length - 46; i >= 0; i--) {
    if (zip[i] === 0x50 && zip[i + 1] === 0x4b && zip[i + 2] === 0x01 && zip[i + 3] === 0x02) {
      return new DataView(zip.buffer, zip.byteOffset + i);
    }
  }
  throw new Error('no central directory');
}

// Deterministic, compressible test data plus a little noise.
const text = new TextEncoder().encode('hello zip '.repeat(50_000));
const noise = new Uint8Array(300_000);
for (let i = 0, x = 7; i < noise.length; i++) noise[i] = x = (x * 1103515245 + 12345) & 0xff;
const files: Record<string, Uint8Array> = {
  'notes.txt': text,
  'photo.jpg': noise,
  'empty.bin': new Uint8Array(0),
};

// Create -> read round-trip through the streaming writer, both compression modes.
for (const compression of ['store', 'normal'] as const) {
  const sources: ZipSource[] = Object.entries(files).map(([name, bytes]) => ({
    name,
    size: bytes.length,
    read: async (offset, length) => bytes.slice(offset, offset + length),
  }));
  const chunks: Uint8Array[] = [];
  let lastProgress = 0;
  await streamZip(
    sources,
    compression,
    async (c) => void chunks.push(c.slice()),
    (f) => {
      lastProgress = f;
    },
  );
  const zip = concat(chunks);
  check(`${compression}: progress reaches 1`, lastProgress === 1);

  const index = await readZipIndex(memSource(zip));
  check(`${compression}: entry count`, index.items.length === 3 && index.unsafeCount === 0);
  check(`${compression}: total size`, index.totalSize === text.length + noise.length);
  for (const item of index.items) {
    check(
      `${compression}: ${item.path} round-trips`,
      equal(await extract(zip, item), files[item.path]),
    );
  }
  const notes = index.items.find((i) => i.path === 'notes.txt')!;
  check(
    `${compression}: notes method`,
    compression === 'store'
      ? notes.method === 0
      : notes.method === 8 && notes.compressedSize < text.length,
  );
  check(
    `${compression}: jpg is stored`,
    index.items.find((i) => i.path === 'photo.jpg')!.method === 0,
  );
}

// In-memory stored zip (core/media writeZip) round-trip, with folders.
{
  const zip = buildStoredZip([
    { name: 'pages/page-1.pdf', bytes: noise.subarray(0, 1000) },
    { name: 'pages/page-2.pdf', bytes: text.subarray(0, 500) },
  ]);
  const index = await readZipIndex(memSource(zip));
  check(
    'stored zip entries',
    index.items.map((i) => i.path).join() === 'pages/page-1.pdf,pages/page-2.pdf',
  );
  check(
    'stored zip folder',
    index.items[0].folder === 'pages/' && index.items[0].name === 'page-1.pdf',
  );
  check(
    'stored zip method',
    index.items.every((i) => i.method === 0),
  );
  check('stored zip bytes', equal(await extract(zip, index.items[1]), text.subarray(0, 500)));
}

// Zip Slip: unsafe paths are rejected, harmless ones normalised.
{
  check('rejects ..', safeEntryPath('../evil.sh') === null);
  check('rejects nested ..', safeEntryPath('a/../../evil.sh') === null);
  check('rejects absolute', safeEntryPath('/etc/passwd') === null);
  check('rejects drive letter', safeEntryPath('C:\\Windows\\evil.dll') === null);
  check('rejects backslash ..', safeEntryPath('a\\..\\..\\evil') === null);
  check('normalises', safeEntryPath('./a//b\\c.txt') === 'a/b/c.txt');
  check('empty is null', safeEntryPath('./') === null);

  const zip = zipSync({ '../evil.sh': new Uint8Array([1]), 'ok.txt': new Uint8Array([2]) });
  const index = await readZipIndex(memSource(zip));
  check('index drops slip entry', index.unsafeCount === 1 && index.items.length === 1);
  check('index keeps safe entry', index.items[0].path === 'ok.txt');

  check(
    'dedupe strips folders',
    dedupeNames(['../a.txt', 'A.txt', 'a.txt']).join() === '.._a.txt,A.txt,a (1).txt',
  );
  check('archive name has no folders', toArchiveFileName('../x/y') === '_x_y.zip');
}

// Zip-bomb limits.
{
  // A header that declares more than the per-entry cap is refused before inflating anything.
  const big = zipSync({ 'bomb.bin': new Uint8Array(1024) });
  centralRecord(big).setUint32(24, MAX_ENTRY_BYTES + 1, true);
  check(
    'declared size over limit',
    await rejects(() => readZipIndex(memSource(big)), /more than 500 MB/),
  );

  // Entries each at the per-entry cap that add up past the total cap.
  const trio = zipSync({
    'a.bin': new Uint8Array(1),
    'b.bin': new Uint8Array(1),
    'c.bin': new Uint8Array(1),
  });
  for (let i = trio.length - 46, n = 0; i >= 0 && n < 3; i--) {
    if (trio[i] === 0x50 && trio[i + 1] === 0x4b && trio[i + 2] === 0x01 && trio[i + 3] === 0x02) {
      new DataView(trio.buffer, trio.byteOffset + i).setUint32(24, MAX_ENTRY_BYTES, true);
      n++;
    }
  }
  check(
    'total size over limit',
    await rejects(() => readZipIndex(memSource(trio)), /more than 1 GB/),
  );

  // A header that lies low: inflating must stop once output passes the declared size.
  const liar = zipSync({ 'zeros.bin': new Uint8Array(5 * 1024 * 1024) }, { level: 9 });
  centralRecord(liar).setUint32(24, 1024, true);
  const [item] = (await readZipIndex(memSource(liar))).items;
  check('lying header indexed', item.size === 1024 && item.method === 8);
  check(
    'inflation stops at declared size',
    await rejects(() => extract(liar, item), /larger than the zip claims/),
  );
}

check('not a zip', await rejects(() => readZipIndex(memSource(text)), /valid zip/));

console.log(`zip: ${passed} checks passed`);

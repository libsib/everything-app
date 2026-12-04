/**
 * Checks for the glue of the web utility tools (currency rates cache/fetch, hashing,
 * QR export/history, zip jobs). The maths and formats are tested in their packages;
 * this runs the exact web code paths in bun.
 * Run: bun run --cwd apps/web test
 */
import { RATES_SOURCES } from '@everything/calc/currency';
import { digestHex, HASH_ALGORITHMS } from '@everything/calc/text';
import { buildQrMatrix, upsertHistoryEntry, type HistoryEntry } from '@everything/qr';
import { buildStoredZip, MAX_ENTRY_BYTES, type ZipItem } from '@everything/zip';

import {
  CACHE_KEY,
  fetchLatestRates,
  loadCachedRates,
  ratesStatus,
  saveRates,
} from '../src/tools/currency-convert/lib/rates';
import {
  detectorFormatToType,
  HISTORY_KEY,
  loadHistory,
  pngScale,
  qrSvg,
  QUIET,
  saveHistory,
} from '../src/tools/qr-code/lib/glue';
import { hashBlob, hashText } from '../src/tools/text-tools/lib/hash';
import { runZipJob, type ZipJobResult } from '../src/tools/zip-tools/lib/jobs';

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}\n     ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function memoryStore() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const utf8 = (s: string) => new TextEncoder().encode(s);
const text = async (b: Blob) => new TextDecoder().decode(await b.arrayBuffer());

// ---- Currency: cache + fetch fallbacks ----
const V1 = {
  base: 'EUR',
  date: '2026-12-02',
  rates: Object.fromEntries(
    ['USD', 'INR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'SGD', 'AED', 'SEK'].map((c, i) => [
      c,
      i + 1.5,
    ]),
  ),
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

await check('rates cache round-trip', () => {
  const store = memoryStore();
  assert(loadCachedRates(store) === null, 'empty cache');
  saveRates(store, { date: V1.date, rates: { EUR: 1, ...V1.rates } });
  const back = loadCachedRates(store);
  assert(back?.date === V1.date && back.rates.USD === 1.5, 'round trip');
  store.setItem(CACHE_KEY, '{not json');
  assert(loadCachedRates(store) === null, 'broken cache ignored');
  assert(loadCachedRates(null) === null, 'no storage');
});

await check('fetchLatestRates falls back to the next source and caches', async () => {
  const store = memoryStore();
  const urls: string[] = [];
  const rates = await fetchLatestRates(async (url) => {
    urls.push(url);
    return url === RATES_SOURCES[0] ? json({ error: 'down' }, 503) : json(V1);
  }, store);
  assert(rates.rates.INR === 2.5, 'parsed');
  assert(urls.join() === RATES_SOURCES.join(), `tried ${urls.join()}`);
  assert(loadCachedRates(store)?.date === V1.date, 'cached');
});

await check('fetchLatestRates rejects malformed payloads', async () => {
  let threw = false;
  try {
    await fetchLatestRates(async () => json({ base: 'USD', date: 'x', rates: {} }), null);
  } catch {
    threw = true;
  }
  assert(threw, 'should throw');
});

await check('ratesStatus', () => {
  const r = { date: '2026-12-02', rates: { EUR: 1 } };
  assert(
    ratesStatus(r, false, false) === 'ECB rates from 2 Dec 2026',
    ratesStatus(r, false, false),
  );
  assert(ratesStatus(r, false, true).startsWith('Offline'), 'offline');
  assert(ratesStatus(null, true, false) === 'Loading rates…', 'loading');
});

// ---- Text tools: hashing (WebCrypto SHA vs the package's pure hashers) ----
const KNOWN_ABC: Record<string, string> = {
  MD5: '900150983cd24fb0d6963f7d28e17f72',
  'SHA-256': 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
};
for (const algo of HASH_ALGORITHMS) {
  await check(`hashText ${algo} matches the package`, async () => {
    const sample = 'héllo wörld 👋\n';
    assert((await hashText(sample, algo)) === digestHex(algo, utf8(sample)), 'mismatch');
    if (KNOWN_ABC[algo]) assert((await hashText('abc', algo)) === KNOWN_ABC[algo], 'abc');
  });
  await check(`hashBlob ${algo} in small chunks`, async () => {
    const bytes = crypto.getRandomValues(new Uint8Array(10_000));
    const seen: number[] = [];
    const hex = await hashBlob(
      { file: new Blob([bytes]), algorithm: algo },
      (f) => seen.push(f),
      999,
    );
    assert(hex === digestHex(algo, bytes), 'digest');
    assert(seen.length === 11 && seen[seen.length - 1] === 1, `progress ${seen.join()}`);
  });
}
await check('hashBlob of an empty file', async () => {
  const hex = await hashBlob({ file: new Blob([]), algorithm: 'MD5' });
  assert(hex === 'd41d8cd98f00b204e9800998ecf8427e', hex);
});

// ---- QR: SVG/PNG export and history storage ----
await check('qrSvg', () => {
  const m = buildQrMatrix('https://example.com');
  const svg = qrSvg(m, 4);
  const px = (m.size + QUIET * 2) * 4;
  assert(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), 'root');
  assert(svg.includes(`width="${px}"`) && svg.includes(m.path), 'size and path');
  assert(pngScale(m) * (m.size + QUIET * 2) >= 900, 'png big enough');
  assert(Number.isInteger(pngScale(m)), 'whole pixels per module');
});

await check('detectorFormatToType', () => {
  assert(detectorFormatToType('qr_code') === 'qr', 'qr');
  assert(detectorFormatToType('ean_13') === 'ean13', 'ean');
  assert(detectorFormatToType('data_matrix') === 'datamatrix', 'dm');
  assert(detectorFormatToType('upc_a') === 'upc_a', 'upc');
});

await check('history storage', () => {
  const store = memoryStore();
  let h: HistoryEntry[] = loadHistory(store);
  assert(h.length === 0, 'empty');
  h = upsertHistoryEntry(h, { type: 'qr', data: 'a' }, 1);
  h = upsertHistoryEntry(h, { type: 'qr', data: 'b' }, 2);
  saveHistory(store, h);
  const back = loadHistory(store);
  assert(back.length === 2 && back[0].data === 'b', 'newest first');
  saveHistory(store, []);
  assert(!store.map.has(HISTORY_KEY), 'cleared');
  store.setItem(HISTORY_KEY, '[{"bad":1}]');
  assert(loadHistory(store).length === 0, 'invalid dropped');
});

// ---- Zip: create → index → extract, through the worker's job runner ----
const asFile = (name: string, body: string | Uint8Array) =>
  new File([typeof body === 'string' ? body : (body as Uint8Array<ArrayBuffer>)], name);

await check('zip create, list and extract round-trip', async () => {
  const big = 'lorem ipsum '.repeat(50_000);
  for (const compression of ['store', 'normal'] as const) {
    const progress: number[] = [];
    const made = (await runZipJob(
      {
        kind: 'create',
        files: [asFile('a.txt', big), asFile('a.txt', 'second'), asFile('pic.jpg', 'jpeg')],
        compression,
      },
      (p) => progress.push(p),
    )) as Extract<ZipJobResult, { kind: 'create' }>;
    assert(made.blob.type === 'application/zip', 'mime');
    assert(progress[progress.length - 1] === 1, 'progress to 1');
    if (compression === 'normal') assert(made.blob.size < big.length / 10, 'deflated');

    const listed = (await runZipJob({ kind: 'index', zip: made.blob })) as Extract<
      ZipJobResult,
      { kind: 'index' }
    >;
    const names = listed.index.items.map((i) => i.path).join();
    assert(names === 'a (1).txt,a.txt,pic.jpg', names);

    const out = (await runZipJob({
      kind: 'extract',
      zip: made.blob,
      items: listed.index.items,
    })) as Extract<ZipJobResult, { kind: 'extract' }>;
    const byPath = Object.fromEntries(out.files.map((f) => [f.path, f.blob]));
    assert((await text(byPath['a.txt'])) === big, 'a.txt');
    assert((await text(byPath['a (1).txt'])) === 'second', 'a (1).txt');
  }
});

await check('zip: Zip Slip entries are dropped, folders kept', async () => {
  const evil = buildStoredZip([
    { name: '../evil.txt', bytes: utf8('x') },
    { name: '/abs.txt', bytes: utf8('x') },
    { name: 'docs/ok.txt', bytes: utf8('fine') },
  ]);
  const listed = (await runZipJob({
    kind: 'index',
    zip: new Blob([evil as Uint8Array<ArrayBuffer>]),
  })) as Extract<ZipJobResult, { kind: 'index' }>;
  assert(listed.index.unsafeCount === 2, `unsafe ${listed.index.unsafeCount}`);
  assert(listed.index.items.map((i) => i.path).join() === 'docs/ok.txt', 'safe kept');
});

await check('zip: an entry that inflates past its declared size is stopped', async () => {
  const zip = buildStoredZip([{ name: 'bomb.txt', bytes: utf8('a'.repeat(100_000)) }]);
  const listed = (await runZipJob({
    kind: 'index',
    zip: new Blob([zip as Uint8Array<ArrayBuffer>]),
  })) as Extract<ZipJobResult, { kind: 'index' }>;
  const lying: ZipItem = { ...listed.index.items[0], size: 10 };
  let message = '';
  try {
    await runZipJob({
      kind: 'extract',
      zip: new Blob([zip as Uint8Array<ArrayBuffer>]),
      items: [lying],
    });
  } catch (e) {
    message = e instanceof Error ? e.message : String(e);
  }
  assert(message.includes('larger than the zip claims'), message);
  assert(MAX_ENTRY_BYTES > 0, 'limit exported');
});

await check('zip: not a zip', async () => {
  let message = '';
  try {
    await runZipJob({ kind: 'index', zip: new Blob(['hello']) });
  } catch (e) {
    message = e instanceof Error ? e.message : String(e);
  }
  assert(message.includes('valid zip'), message);
});

console.log(`web utilities: ${passed} checks passed`);

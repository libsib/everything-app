/**
 * Self-checks for @everything/qr. Run: bun run --cwd packages/qr test
 * Exits non-zero on the first failure.
 */
import {
  buildContact,
  buildQrMatrix,
  buildWifi,
  filterHistory,
  MAX_HISTORY_ITEMS,
  normalizeLink,
  parseHistory,
  parseScan,
  upsertHistoryEntry,
  type ParsedScan,
} from '../src';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL ${name}`);
    process.exit(1);
  }
  passed++;
}

function field(parsed: ParsedScan, label: string): string | undefined {
  return parsed.fields.find((f) => f.label === label)?.value;
}

// Wi-Fi: build -> parse, including characters that need escaping.
{
  const ssid = 'Café; "Home":Net\\5G';
  const password = 'p@ss;word,with:specials';
  const wpa = parseScan(buildWifi({ ssid, password, security: 'WPA', hidden: true }));
  check('wifi kind', wpa.kind === 'wifi');
  check('wifi ssid', field(wpa, 'Network (SSID)') === ssid);
  check('wifi password', field(wpa, 'Password') === password);
  check('wifi security', field(wpa, 'Security') === 'WPA');
  check('wifi hidden', field(wpa, 'Hidden') === 'Yes');

  const open = parseScan(
    buildWifi({ ssid: 'Guest', password: 'ignored', security: 'nopass', hidden: false }),
  );
  check('open wifi ssid', field(open, 'Network (SSID)') === 'Guest');
  check('open wifi has no password', field(open, 'Password') === undefined);
  check('open wifi security', field(open, 'Security') === 'None (open)');
  check('open wifi not hidden', field(open, 'Hidden') === undefined);
}

// Contact: build -> parse, both formats.
{
  const input = { name: 'Ada Byron Lovelace', phone: '+44 20 7946 0000', email: 'ada@example.com' };
  for (const format of ['mecard', 'vcard'] as const) {
    const parsed = parseScan(buildContact(input, format));
    check(`${format} kind`, parsed.kind === 'contact');
    check(`${format} phone`, field(parsed, 'Phone') === input.phone);
    check(`${format} email`, field(parsed, 'Email') === input.email);
  }
  check('vcard name', field(parseScan(buildContact(input, 'vcard')), 'Name') === input.name);
  const tricky = { name: 'Smith; Jr, John', phone: '', email: 'a;b@example.com' };
  const v = parseScan(buildContact(tricky, 'vcard'));
  check('vcard escaped name', field(v, 'Name') === tricky.name);
  check('vcard escaped email', field(v, 'Email') === tricky.email);
  check('vcard empty phone dropped', field(v, 'Phone') === undefined);
  const m = parseScan(buildContact({ name: 'Ada', phone: '1;2', email: '' }, 'mecard'));
  check('mecard escaped phone', field(m, 'Phone') === '1;2');
}

// URL: normalise -> parse.
{
  const https = parseScan(normalizeLink('example.com/path?q=1'));
  check(
    'bare domain gets https',
    https.kind === 'url' && field(https, 'URL') === 'https://example.com/path?q=1',
  );
  check(
    'https opens without confirm',
    https.action?.url === 'https://example.com/path?q=1' && !https.action.confirm,
  );
  const http = parseScan(normalizeLink('http://example.com'));
  check('http kept', field(http, 'URL') === 'http://example.com');
  check('http asks to confirm', http.action?.confirm === true);
  check('mailto untouched', normalizeLink('mailto:a@b.c') === 'mailto:a@b.c');
  check('empty link', normalizeLink('   ') === '');
  check('plain text', parseScan('hello world').kind === 'text');
}

// QR matrix: deterministic, square, and rejects oversize input.
{
  const a = buildQrMatrix('https://example.com');
  check('matrix size', a.size >= 21 && (a.size - 17) % 4 === 0);
  check(
    'matrix path',
    a.path.startsWith('M') && a.path === buildQrMatrix('https://example.com').path,
  );
  let threw = false;
  try {
    buildQrMatrix('x'.repeat(5000));
  } catch {
    threw = true;
  }
  check('matrix too long throws', threw);
}

// History: parse, upsert, filter.
{
  const raw = [
    { id: 'a', data: 'WIFI:T:WPA;S:Home;P:x;;', type: 'qr', scannedAt: 1 },
    { id: 'b', data: 'WIFI:T:WPA;S:Home;P:x;;', type: 'qr', scannedAt: 5 },
    { id: 'c', data: '5901234123457', type: 'ean13', scannedAt: 3 },
    { id: '', data: 'bad', type: 'qr', scannedAt: 4 },
    'junk',
  ];
  const list = parseHistory(raw);
  check('history dedupes + drops invalid', list.length === 2);
  check('history newest first', list[0].id === 'b' && list[1].id === 'c');
  check('history non-array', parseHistory({}).length === 0);

  const moved = upsertHistoryEntry(list, { type: 'ean13', data: '5901234123457' }, 10);
  check('upsert moves existing to front', moved[0].id === 'c' && moved[0].scannedAt === 10);
  check('upsert keeps length', moved.length === 2);
  const added = upsertHistoryEntry(moved, { type: 'qr', data: 'https://x.dev' }, 11);
  check(
    'upsert adds new',
    added.length === 3 && added[0].data === 'https://x.dev' && added[0].id !== '',
  );

  check(
    'filter by parsed field',
    filterHistory(added, 'home')
      .map((e) => e.id)
      .join() === 'b',
  );
  check(
    'filter by barcode label',
    filterHistory(added, 'EAN-13')
      .map((e) => e.id)
      .join() === 'c',
  );
  check('filter empty query', filterHistory(added, '  ').length === 3);

  let many = parseHistory([]);
  for (let i = 0; i < MAX_HISTORY_ITEMS + 5; i++)
    many = upsertHistoryEntry(many, { type: 'qr', data: `${i}` }, i);
  check('history capped', many.length === MAX_HISTORY_ITEMS);
}

console.log(`qr: ${passed} checks passed`);

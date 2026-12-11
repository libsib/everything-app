/**
 * Checks the web glue around `@everything/pdf` for the PDF tools (pure functions only;
 * the PDF logic itself is tested in packages/pdf).
 * Run: bun run --cwd apps/web test
 */
import { PDFDocument, PDFName, PDFRawStream } from '@everything/pdf';
import { unzipSync } from 'fflate';

import { fitLongEdge, turnedSideways } from '../src/lib/canvasJpeg';
import { openPdf } from '../src/lib/pdf';
import { baseName, needsPassword, plural } from '../src/lib/pdfFiles';
import {
  buildRasterPdfForTarget,
  compressPdfToTarget,
} from '../src/tools/compress-target/lib/pdfTarget';
import { pagesLabel, toItems, zipItems } from '../src/tools/pdf-images/lib/items';
import { beginStroke, extendStroke, MIN_STEP, nudged } from '../src/tools/pdf-sign/lib/pad';
import { summarizePages, textStats } from '../src/tools/pdf-to-text/lib/summary';

let passed = 0;
async function check(name: string, fn: () => unknown) {
  try {
    const ok = await fn();
    if (ok === false) throw new Error('returned false');
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}

// Image sizing for images → PDF and compression.
await check('fitLongEdge never upscales', () => {
  const s = fitLongEdge(800, 600, 2480);
  return s.width === 800 && s.height === 600;
});
await check('fitLongEdge scales the long side', () => {
  const s = fitLongEdge(4000, 3000, 2000);
  return s.width === 2000 && s.height === 1500;
});
await check('fitLongEdge portrait + rounding, min 1px', () => {
  const s = fitLongEdge(3, 9000, 1200);
  return s.height === 1200 && s.width === 1;
});
await check('turnedSideways', () =>
  [
    turnedSideways(400, 300, 300, 400),
    !turnedSideways(400, 300, 200, 150),
    !turnedSideways(300, 300, 300, 300),
  ].every(Boolean),
);

// Names and small helpers.
await check('baseName', () =>
  [
    baseName('report.final.pdf') === 'report.final',
    baseName('README') === 'README',
    baseName('.hidden') === '.hidden',
  ].every(Boolean),
);
await check('plural', () => plural(1, 'page') === '1 page' && plural(3, 'page') === '3 pages');
await check('needsPassword', () =>
  [
    needsPassword({ kind: 'needs-password', index: 0, wrongPassword: false }),
    !needsPassword({ kind: 'done' }),
    !needsPassword(null),
  ].every(Boolean),
);

// Opening PDFs, with and without a password.
const plain = await PDFDocument.create();
plain.addPage([100, 100]);
const plainBlob = new Blob([(await plain.save()) as Uint8Array<ArrayBuffer>]);
const locked = await PDFDocument.create();
locked.addPage([100, 100]);
locked.addPage([100, 100]);
locked.encrypt({ userPassword: 'pw', ownerPassword: 'pw', algorithm: 'AES-256' });
const lockedBlob = new Blob([(await locked.save()) as Uint8Array<ArrayBuffer>]);

await check('openPdf plain', async () => {
  const doc = await openPdf(plainBlob);
  return !needsPassword(doc) && doc.getPageCount() === 1;
});
await check('openPdf asks for a password', async () => {
  const r = await openPdf(lockedBlob);
  return needsPassword(r) && !r.wrongPassword;
});
await check('openPdf wrong password', async () => {
  const r = await openPdf(lockedBlob, 'nope');
  return needsPassword(r) && r.wrongPassword;
});
await check('openPdf right password', async () => {
  const doc = await openPdf(lockedBlob, 'pw');
  return !needsPassword(doc) && doc.getPageCount() === 2;
});
await check('openPdf damaged file throws a readable error', async () => {
  try {
    await openPdf(new Blob(['not a pdf']));
    return false;
  } catch (e) {
    return e instanceof Error && /damaged/.test(e.message);
  }
});

// Extracted images → items and zip.
const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const items = toItems('scan.pdf', [
  {
    id: '5 0 R',
    pages: [2, 4],
    width: 640,
    height: 480,
    format: 'jpeg',
    bytes: jpegBytes,
    cmyk: false,
  },
  {
    id: '7 0 R',
    pages: [3],
    width: 16,
    height: 16,
    format: 'png',
    bytes: new Uint8Array([1, 2, 3]),
    cmyk: false,
  },
]);
await check('toItems names and flags', () =>
  [
    items[0].name === 'scan-p2-1.jpg',
    items[1].name === 'scan-p3-2.png',
    !items[0].small && items[1].small,
    items[0].blob.type === 'image/jpeg' && items[0].blob.size === 4,
  ].every(Boolean),
);
await check('pagesLabel', () =>
  [
    pagesLabel([3]) === 'Page 3',
    pagesLabel([1, 2]) === 'Pages 1, 2',
    pagesLabel([1, 2, 3, 4, 5]) === 'Pages 1, 2, 3 +2',
  ].every(Boolean),
);
await check('zipItems round-trips', async () => {
  const zip = zipItems(items);
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  return (
    zip.type === 'application/zip' &&
    Object.keys(files).join() === 'scan-p2-1.jpg,scan-p3-2.png' &&
    files['scan-p2-1.jpg'].join() === jpegBytes.join()
  );
});

// PDF → text.
await check('summarizePages joins pages with text', () => {
  const s = summarizePages(['Hello', '', 'World']);
  return (
    s.text === 'Hello\n\nWorld' && s.pagesRead === 3 && s.textPages === 2 && s.emptyPages === 1
  );
});
await check('summarizePages scanned only', () => {
  const s = summarizePages(['', '']);
  return s.text === '' && s.textPages === 0 && s.emptyPages === 2;
});
await check('textStats', () => textStats('one two', 1) === '1 page · 2 words · 7 characters');

// Signature pad.
await check('pad strokes', () => {
  let strokes = beginStroke([], { x: 0, y: 0 });
  const same = extendStroke(strokes, { x: MIN_STEP / 2, y: 0 });
  if (same !== strokes) return false; // too close: unchanged (same array)
  strokes = extendStroke(strokes, { x: 10, y: 0 });
  strokes = beginStroke(strokes, { x: 5, y: 5 });
  return strokes.length === 2 && strokes[0].length === 2 && strokes[1].length === 1;
});
await check('extendStroke with no stroke is a no-op', () => {
  const none: { x: number; y: number }[][] = [];
  return extendStroke(none, { x: 1, y: 1 }) === none;
});
await check('nudged clamps to the page', () => {
  const a = nudged({ x: 0.5, y: 0.5 }, 1, -1, 0.02);
  const b = nudged({ x: 0.99, y: 0.01 }, 1, -1, 0.02);
  return Math.abs(a.x - 0.52) < 1e-9 && Math.abs(a.y - 0.48) < 1e-9 && b.x === 1 && b.y === 0;
});

await check('compressPdfToTarget shrinks uncompressed non-image streams', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 400]);
  const rawContent = new TextEncoder().encode(
    'BT /F1 12 Tf 10 10 Td (Repeat text) Tj ET\n'.repeat(120),
  );
  const streamRef = doc.context.register(PDFRawStream.of(doc.context.obj({}), rawContent));
  page.node.set(PDFName.of('Contents'), streamRef);
  const rawPdf = new Blob([
    (await doc.save({ useObjectStreams: false })) as Uint8Array<ArrayBuffer>,
  ]);
  const file = new File([rawPdf], 'text-heavy.pdf', { type: 'application/pdf' });
  const res = await compressPdfToTarget(
    { file, targetBytes: Math.floor(file.size / 2) },
    async () => {
      throw new Error('should not be called');
    },
  );
  return (
    res.kind === 'done' && res.output !== null && res.hitTarget && res.afterBytes < file.size / 2
  );
});

await check('buildRasterPdfForTarget packs flattened pages and detects hitTarget', async () => {
  const tinyJpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
    0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x03, 0x02, 0x02, 0x03, 0x02, 0x02, 0x03,
    0x03, 0x03, 0x03, 0x04, 0x03, 0x03, 0x04, 0x05, 0x08, 0x05, 0x05, 0x04, 0x04, 0x05, 0x0a, 0x07,
    0x07, 0x06, 0x08, 0x0c, 0x0a, 0x0c, 0x0c, 0x0b, 0x0a, 0x0b, 0x0b, 0x0d, 0x0e, 0x12, 0x10, 0x0d,
    0x0e, 0x11, 0x0e, 0x0b, 0x0b, 0x10, 0x16, 0x10, 0x11, 0x13, 0x14, 0x15, 0x15, 0x15, 0x0c, 0x0f,
    0x17, 0x18, 0x16, 0x14, 0x18, 0x12, 0x14, 0x15, 0x14, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x09, 0xff, 0xc4, 0x00, 0x14,
    0x10, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xd2, 0xcf, 0x20, 0xff,
    0xd9,
  ]);
  const res = await buildRasterPdfForTarget({
    fileName: 'big.pdf',
    beforeBytes: 500_000,
    targetBytes: 50_000,
    pages: [{ widthPt: 595, heightPt: 842, jpeg: tinyJpeg }],
  });
  return res.kind === 'done' && res.output !== null && res.hitTarget && res.afterBytes < 50_000;
});

console.log(`pdf tools: ${passed} checks passed`);

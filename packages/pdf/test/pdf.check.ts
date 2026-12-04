/**
 * Self-checks for the PDF page tools and password handling (the repo has no test runner).
 * Builds small PDFs in memory with pdf-lib. Run: bun run --cwd packages/pdf test
 * Exits non-zero on the first failure.
 */
import {
  assertHasRotations,
  copyPagesToNewPdf,
  degrees,
  encryptPdf,
  isReordered,
  loadPdfBytes,
  mergePdfs,
  organizePages,
  PdfError,
  pdfBaseName,
  pdfOutputName,
  PdfPasswordError,
  PDFDocument,
  pdfLockStateOfBytes,
  rotatePages,
  savePdfBytes,
  splitEachPage,
  splitIndices,
} from '../src';
import { drawPageNumbers, drawWatermark } from '../src/stamp';

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n     ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function eq<T>(actual: T, expected: T, what: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  assert(a === e, `${what}: got ${a}, expected ${e}`);
}

async function rejects(fn: () => Promise<unknown>, test: (e: unknown) => boolean, what: string) {
  try {
    await fn();
  } catch (e) {
    assert(test(e), `${what}: wrong error ${String(e)}`);
    return;
  }
  throw new Error(`${what}: did not throw`);
}

/**
 * A PDF with `count` pages; page i is (100 + i) points wide, so pages can be told apart
 * after copying/reordering.
 */
async function makePdf(count: number): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < count; i++) doc.addPage([100 + i, 200]);
  return doc;
}

const widths = (doc: PDFDocument) => doc.getPages().map((p) => p.getWidth());

/** Round-trips through bytes, like saving and reopening a file. */
async function reload(doc: PDFDocument, password?: string): Promise<PDFDocument> {
  return loadPdfBytes(await savePdfBytes(doc), password === undefined ? {} : { password });
}

await check('merge appends every page of each source in order', async () => {
  const a = await makePdf(2);
  const b = await makePdf(3);
  const progress: string[] = [];
  const out = await mergePdfs(
    [
      { name: 'a.pdf', load: async () => a },
      { name: 'b.pdf', load: async () => b },
    ],
    (done, total) => progress.push(`${done}/${total}`),
  );
  eq(widths(await reload(out)), [100, 101, 100, 101, 102], 'merged page widths');
  eq(progress, ['1/2', '2/2'], 'progress');
});

await check('merge names the file that failed to load', async () => {
  await rejects(
    () =>
      mergePdfs(
        [
          {
            name: 'bad.pdf',
            load: () => loadPdfBytes(new TextEncoder().encode('not a pdf')),
          },
        ],
        () => {},
      ),
    (e) => e instanceof PdfError && e.message.startsWith('bad.pdf: '),
    'merge error',
  );
});

await check('split keep/remove picks the right pages', async () => {
  const src = await makePdf(4);
  const keep = splitIndices(src, 'keep', new Set([1, 3]));
  eq(keep, [1, 3], 'keep indices');
  eq(widths(await copyPagesToNewPdf(src, keep)), [101, 103], 'kept pages');
  const remove = splitIndices(src, 'remove', new Set([0]));
  eq(remove, [1, 2, 3], 'remove indices');
  await rejects(
    async () => splitIndices(src, 'keep', new Set()),
    (e) => e instanceof PdfError,
    'keep nothing',
  );
  await rejects(
    async () => splitIndices(src, 'remove', new Set([0, 1, 2, 3])),
    (e) => e instanceof PdfError,
    'remove everything',
  );
});

await check('split each page makes one padded, ordered PDF per page', async () => {
  const src = await makePdf(10);
  const fractions: number[] = [];
  const parts = await splitEachPage(src, 'doc', (f) => fractions.push(f));
  eq(parts.length, 10, 'part count');
  eq(parts[0].name, 'doc-page-01.pdf', 'first name');
  eq(parts[9].name, 'doc-page-10.pdf', 'last name');
  for (const [i, part] of parts.entries()) {
    const doc = await loadPdfBytes(part.bytes);
    eq(widths(doc), [100 + i], `part ${i} page`);
  }
  eq(fractions[9], 1, 'final progress');
});

await check('rotate adds deltas to existing rotation', async () => {
  const doc = await makePdf(3);
  doc.getPage(1).setRotation(degrees(90));
  rotatePages(doc, { 0: 90, 1: 270, 2: 360 });
  const back = await reload(doc);
  eq(
    back.getPages().map((p) => p.getRotation().angle),
    [90, 0, 0],
    'rotations',
  );
  await rejects(
    async () => assertHasRotations({ 0: 0, 1: 360 }),
    (e) => e instanceof PdfError,
    'no rotation',
  );
});

await check('organize reorders, duplicates and drops pages', async () => {
  const src = await makePdf(3);
  const out = await organizePages(src, [2, 0, 0]);
  eq(widths(await reload(out)), [102, 100, 100], 'organized pages');
  assert(isReordered([2, 0, 0], 3), 'reordered');
  assert(!isReordered([0, 1, 2], 3), 'untouched');
  await rejects(
    () => organizePages(src, []),
    (e) => e instanceof PdfError,
    'empty order',
  );
  await rejects(
    () => organizePages(src, [3]),
    (e) => e instanceof PdfError,
    'out of range',
  );
});

await check('stamp draws a watermark and page numbers on every page', async () => {
  const doc = await makePdf(2);
  doc.getPage(1).setRotation(degrees(90));
  const before = (await savePdfBytes(doc)).length;
  await drawWatermark(doc, { text: 'DRAFT', strength: 'medium', position: 'diagonal' });
  await drawPageNumbers(doc, { format: 'of-total', position: 'bottom-center' });
  const bytes = await savePdfBytes(doc);
  assert(bytes.length > before, 'stamped file grew');
  const back = await loadPdfBytes(bytes);
  for (const page of back.getPages()) {
    const contents = page.node.Contents();
    assert(contents, 'page has content');
  }
  await rejects(
    () => drawWatermark(doc, { text: '   ', strength: 'light', position: 'center' }),
    (e) => e instanceof PdfError,
    'empty watermark',
  );
  await rejects(
    () => drawWatermark(doc, { text: 'こんにちは', strength: 'light', position: 'center' }),
    (e) => e instanceof PdfError,
    'unsupported characters',
  );
});

await check('encrypt then load with the password', async () => {
  const doc = await makePdf(2);
  encryptPdf(doc, 'secret');
  const bytes = await savePdfBytes(doc);

  eq(await pdfLockStateOfBytes(bytes), 'password', 'lock state');
  await rejects(
    () => loadPdfBytes(bytes),
    (e) => e instanceof PdfPasswordError && !e.wrongPassword,
    'no password',
  );
  await rejects(
    () => loadPdfBytes(bytes, { password: 'nope' }),
    (e) => e instanceof PdfPasswordError && e.wrongPassword,
    'wrong password',
  );
  const opened = await loadPdfBytes(bytes, { password: 'secret' });
  eq(widths(opened), [100, 101], 'decrypted pages');

  // The unlocked copy must not look encrypted to other readers.
  const unlocked = await savePdfBytes(opened);
  eq(await pdfLockStateOfBytes(unlocked), 'none', 'unlocked copy');
});

await check('lock state: plain, owner-password only, damaged', async () => {
  eq(await pdfLockStateOfBytes(await savePdfBytes(await makePdf(1))), 'none', 'plain');

  const restricted = await makePdf(1);
  restricted.encrypt({ userPassword: '', ownerPassword: 'owner', algorithm: 'AES-256' });
  const bytes = await savePdfBytes(restricted);
  eq(await pdfLockStateOfBytes(bytes), 'restricted', 'owner-only');
  // No password given: the empty-password fallback opens it.
  eq(widths(await loadPdfBytes(bytes)), [100], 'owner-only opens');

  await rejects(
    () => pdfLockStateOfBytes(new TextEncoder().encode('garbage')),
    (e) => e instanceof PdfError && !(e instanceof PdfPasswordError),
    'damaged',
  );
});

await check('output names', () => {
  eq(pdfBaseName('report.pdf'), 'report', 'strips .pdf');
  eq(pdfBaseName('my.scan.final.PDF'), 'my.scan.final', 'only the last extension');
  eq(pdfBaseName('.pdf'), '.pdf', 'dotfile kept');
  eq(pdfBaseName('  '), 'document', 'empty fallback');
  eq(pdfOutputName('report.pdf', 'rotated'), 'report-rotated.pdf', 'suffix');
  eq(pdfOutputName('report.pdf', 'pages', 'zip'), 'report-pages.zip', 'extension');
});

console.log(`\n${passed} checks passed`);

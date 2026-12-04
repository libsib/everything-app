/**
 * Checks for the web PDF tools: the exact job functions their workers run (lib/jobs.ts),
 * on small PDFs built in memory, plus the pure page-edit helpers.
 * Run: bun run --cwd apps/web test
 */
import { loadPdfBytes, PDFDocument, savePdfBytes } from '@everything/pdf';
import { readZipIndex } from '@everything/zip';

import type { PdfInput, PdfJobResult } from '../src/lib/pdf';
import { runMergeJob } from '../src/tools/pdf-merge/lib/jobs';
import { runOrganizeJob } from '../src/tools/pdf-organize/lib/jobs';
import {
  duplicatePage,
  identityOrder,
  movePage,
  removePage,
} from '../src/tools/pdf-organize/lib/order';
import { runProtectJob } from '../src/tools/pdf-protect/lib/jobs';
import { runRotateJob } from '../src/tools/pdf-rotate/lib/jobs';
import { addRotation } from '../src/tools/pdf-rotate/lib/rotations';
import { runSplitJob } from '../src/tools/pdf-split/lib/jobs';
import { runStampJob } from '../src/tools/pdf-stamp/lib/jobs';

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

function eq<T>(actual: T, expected: T, what: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  assert(a === e, `${what}: got ${a}, expected ${e}`);
}

async function rejects(fn: () => Promise<unknown>, pattern: RegExp, what: string) {
  try {
    await fn();
  } catch (e) {
    assert(pattern.test(String(e)), `${what}: wrong error ${String(e)}`);
    return;
  }
  throw new Error(`${what}: did not throw`);
}

/** A PDF whose page i is (100 + offset + i) points wide, so pages can be told apart. */
async function makePdf(count: number, offset = 0, password?: string): Promise<Blob> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < count; i++) doc.addPage([100 + offset + i, 200]);
  if (password)
    doc.encrypt({ userPassword: password, ownerPassword: password, algorithm: 'AES-256' });
  return new Blob([(await savePdfBytes(doc)) as Uint8Array<ArrayBuffer>], {
    type: 'application/pdf',
  });
}

const input = (file: Blob, name = 'report.pdf', password?: string): PdfInput => ({
  file,
  name,
  password,
});

async function open(blob: Blob, password?: string) {
  return loadPdfBytes(new Uint8Array(await blob.arrayBuffer()), password ? { password } : {});
}
const widths = async (blob: Blob, password?: string) =>
  (await open(blob, password)).getPages().map((p) => p.getWidth());

function files(result: PdfJobResult) {
  assert(result.kind === 'files', `expected files, got ${JSON.stringify(result)}`);
  return result;
}

await check('merge keeps order and reports progress', async () => {
  const progress: number[] = [];
  const result = files(
    await runMergeJob(
      { inputs: [input(await makePdf(2), 'a.pdf'), input(await makePdf(1, 50), 'b.pdf')] },
      (p) => progress.push(p),
    ),
  );
  eq(result.files[0].name, 'merged.pdf', 'name');
  eq(await widths(result.files[0].blob), [100, 101, 150], 'pages');
  eq(progress.at(-1), 1, 'progress ends at 1');
});

await check('merge asks for the password of a locked input, then uses it', async () => {
  const locked = await makePdf(1, 10, 'secret');
  const plain = await makePdf(1);
  eq(
    await runMergeJob({ inputs: [input(plain, 'a.pdf'), input(locked, 'b.pdf')] }),
    { kind: 'needs-password', index: 1, wrongPassword: false },
    'needs password',
  );
  eq(
    await runMergeJob({ inputs: [input(plain, 'a.pdf'), input(locked, 'b.pdf', 'nope')] }),
    { kind: 'needs-password', index: 1, wrongPassword: true },
    'wrong password',
  );
  const ok = files(
    await runMergeJob({ inputs: [input(plain, 'a.pdf'), input(locked, 'b.pdf', 'secret')] }),
  );
  eq(await widths(ok.files[0].blob), [100, 110], 'merged with password');
});

await check('split: extract and remove selected pages', async () => {
  const pdf = await makePdf(4);
  const keep = files(await runSplitJob({ input: input(pdf), mode: 'keep', selected: [3, 1] }));
  eq(keep.files[0].name, 'report-extract.pdf', 'extract name');
  eq(await widths(keep.files[0].blob), [101, 103], 'extract pages in order');
  const remove = files(await runSplitJob({ input: input(pdf), mode: 'remove', selected: [0] }));
  eq(remove.files[0].name, 'report-edited.pdf', 'remove name');
  eq(await widths(remove.files[0].blob), [101, 102, 103], 'removed page 1');
  await rejects(
    () => runSplitJob({ input: input(pdf), mode: 'keep', selected: [] }),
    /Select at least one page/,
    'empty extract',
  );
});

await check('split all: one file per page plus a zip of them', async () => {
  const result = files(
    await runSplitJob({ input: input(await makePdf(3)), mode: 'each', selected: [] }),
  );
  eq(
    result.files.map((f) => f.name),
    ['report-page-1.pdf', 'report-page-2.pdf', 'report-page-3.pdf'],
    'names',
  );
  eq(await widths(result.files[2].blob), [102], 'page 3');
  assert(result.zip, 'zip');
  eq(result.zip.name, 'report-pages.zip', 'zip name');
  const zip = result.zip.blob;
  const index = await readZipIndex({
    size: zip.size,
    read: async (o, l) => new Uint8Array(await zip.slice(o, o + l).arrayBuffer()),
  });
  eq(
    index.items.map((i) => i.name),
    result.files.map((f) => f.name),
    'zip entries',
  );

  const single = files(
    await runSplitJob({ input: input(await makePdf(1)), mode: 'each', selected: [] }),
  );
  eq(
    single.files.map((f) => f.name),
    ['report-page-1.pdf'],
    'one page: no zip',
  );
  eq(single.zip, undefined, 'one page: zip omitted');
});

await check('split of a locked PDF', async () => {
  const pdf = await makePdf(2, 0, 'pw');
  eq(
    await runSplitJob({ input: input(pdf), mode: 'keep', selected: [0] }),
    { kind: 'needs-password', index: 0, wrongPassword: false },
    'prompt',
  );
  const ok = files(
    await runSplitJob({ input: input(pdf, 'report.pdf', 'pw'), mode: 'keep', selected: [1] }),
  );
  eq(await widths(ok.files[0].blob), [101], 'unlocked output is plain');
});

await check('rotate', async () => {
  const result = files(
    await runRotateJob({ input: input(await makePdf(3)), rotations: { 0: 90, 2: 270 } }),
  );
  eq(result.files[0].name, 'report-rotated.pdf', 'name');
  const doc = await open(result.files[0].blob);
  eq(
    doc.getPages().map((p) => p.getRotation().angle),
    [90, 0, 270],
    'angles',
  );
  await rejects(
    () => runRotateJob({ input: input(new Blob()), rotations: {} }),
    /Rotate all/,
    'nothing to rotate',
  );
});

await check('rotation edits', () => {
  eq(addRotation({}, 90, 3, 1), { 1: 90 }, 'one page');
  eq(addRotation({ 1: 270 }, 90, 3, 1), {}, 'full turn clears');
  eq(addRotation({ 0: 90 }, 90, 3), { 0: 180, 1: 90, 2: 90 }, 'all pages');
  eq(addRotation({}, -90, 2), { 0: 270, 1: 270 }, 'counter-clockwise');
});

await check('organize', async () => {
  const result = files(await runOrganizeJob({ input: input(await makePdf(3)), order: [2, 0, 0] }));
  eq(result.files[0].name, 'report-organized.pdf', 'name');
  eq(await widths(result.files[0].blob), [102, 100, 100], 'order');
  await rejects(
    () => runOrganizeJob({ input: input(new Blob()), order: [] }),
    /at least one page/,
    'empty',
  );
});

await check('organize edits', () => {
  eq(identityOrder(3), [0, 1, 2], 'identity');
  eq(movePage([0, 1, 2], 0, 2), [1, 2, 0], 'move');
  eq(duplicatePage([0, 1, 2], 1), [0, 1, 1, 2], 'duplicate');
  eq(removePage([0, 1, 2], 1), [0, 2], 'remove');
});

await check('protect: inspect, lock, unlock', async () => {
  const pdf = await makePdf(2);
  eq(
    await runProtectJob({ kind: 'inspect', file: pdf }),
    { kind: 'lock-state', state: 'none' },
    'plain',
  );

  const locked = await runProtectJob({ kind: 'lock', input: input(pdf), newPassword: 's3cret' });
  assert(locked.kind === 'files', 'locked');
  eq(locked.files[0].name, 'report-locked.pdf', 'lock name');
  eq(
    await runProtectJob({ kind: 'inspect', file: locked.files[0].blob }),
    { kind: 'lock-state', state: 'password' },
    'locked state',
  );
  eq(await widths(locked.files[0].blob, 's3cret'), [100, 101], 'opens with the password');

  await rejects(
    () => runProtectJob({ kind: 'unlock', input: input(locked.files[0].blob, 'x.pdf', 'wrong') }),
    /Wrong password/,
    'wrong password',
  );
  const unlocked = await runProtectJob({
    kind: 'unlock',
    input: input(locked.files[0].blob, 'report-locked.pdf', 's3cret'),
  });
  assert(unlocked.kind === 'files', 'unlocked');
  eq(unlocked.files[0].name, 'report-locked-unlocked.pdf', 'unlock name');
  eq(
    await runProtectJob({ kind: 'inspect', file: unlocked.files[0].blob }),
    { kind: 'lock-state', state: 'none' },
    'unlocked state',
  );
  await rejects(
    () => runProtectJob({ kind: 'lock', input: input(pdf), newPassword: '' }),
    /Enter a password/,
    'empty password',
  );
});

await check('stamp: watermark and page numbers, locked input', async () => {
  const pdf = await makePdf(2);
  const wm = files(
    await runStampJob({
      input: input(pdf),
      mode: 'watermark',
      options: { text: 'DRAFT', strength: 'medium', position: 'diagonal' },
    }),
  );
  eq(wm.files[0].name, 'report-watermarked.pdf', 'watermark name');
  eq(await widths(wm.files[0].blob), [100, 101], 'pages kept');
  assert(wm.files[0].blob.size > pdf.size, 'content was added');

  const nums = files(
    await runStampJob({
      input: input(pdf),
      mode: 'numbers',
      options: { format: 'of-total', position: 'bottom-center' },
    }),
  );
  eq(nums.files[0].name, 'report-numbered.pdf', 'numbers name');

  const locked = await makePdf(1, 0, 'pw');
  const options = { format: 'plain', position: 'top-right' } as const;
  eq(
    await runStampJob({ input: input(locked), mode: 'numbers', options }),
    { kind: 'needs-password', index: 0, wrongPassword: false },
    'prompt',
  );
  files(await runStampJob({ input: input(locked, 'report.pdf', 'pw'), mode: 'numbers', options }));
});

console.log(`web pdf tools (merge/split/…): ${passed} checks passed`);

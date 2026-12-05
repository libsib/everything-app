/**
 * Edit PDF's worker jobs and redaction burn-in, run in bun with the same code as the worker.
 * Run: bun run --cwd apps/web test
 */
import { PDFDocument, savePdfBytes, StandardFonts } from '@everything/pdf';
import type { Annotation } from '@everything/pdf/edit/annotations';
import { extractPageTextLayer } from '@everything/pdf/text';

import { burnRedactions, redactionPixels } from '../src/tools/pdf-edit/lib/burn';
import { runEditJob } from '../src/tools/pdf-edit/lib/jobs';

let passed = 0;
async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}\n     ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}
function eq<T>(actual: T, expected: T) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`expected ${b}\n     got      ${a}`);
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

/** A fake but structurally valid JPEG (pdf-lib only parses the SOF header). */
function fakeJpeg(width: number, height: number): Uint8Array {
  const sof = [0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3];
  for (let c = 1; c <= 3; c++) sof.push(c, 0x11, 0);
  return new Uint8Array([0xff, 0xd8, ...sof, ...new Array(64).fill(0), 0xff, 0xd9]);
}

async function samplePdf(password?: string): Promise<Blob> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([600, 800]).drawText('Secret salary 99999', { x: 50, y: 700, size: 14, font });
  doc.addPage([600, 800]).drawText('Second page', { x: 50, y: 700, size: 14, font });
  if (password) await doc.encrypt({ userPassword: password, ownerPassword: password });
  return new Blob([(await savePdfBytes(doc)) as Uint8Array<ArrayBuffer>]);
}

const rect = { x: 0.05, y: 0.1, width: 0.5, height: 0.05 };

await check('redaction boxes in pixels round outwards and stay on the page', () => {
  const a: Annotation[] = [
    { id: '1', page: 0, kind: 'redact', rect: { x: 0.101, y: 0.2, width: 0.3, height: 0.1 } },
    { id: '2', page: 0, kind: 'highlight', rect },
    { id: '3', page: 1, kind: 'redact', rect },
    { id: '4', page: 0, kind: 'redact', rect: { x: 0.9, y: 0.95, width: 0.2, height: 0.2 } },
  ];
  eq(redactionPixels(a, 0, 1000, 500), [
    { x: 101, y: 100, width: 300, height: 50 },
    { x: 900, y: 475, width: 100, height: 25 },
  ]);
  const calls: number[][] = [];
  const ctx = { fillStyle: '', fillRect: (...r: number[]) => void calls.push(r) };
  burnRedactions(ctx as never, a, 1, 100, 100);
  eq([ctx.fillStyle, calls], ['#000000', [[5, 10, 50, 5]]]);
});

await check('jobs: inspect, password, edit without redaction', async () => {
  const locked = await samplePdf('pw');
  eq(await runEditJob({ kind: 'inspect', file: locked }), {
    kind: 'needs-password',
    index: 0,
    wrongPassword: false,
  });
  eq(await runEditJob({ kind: 'inspect', file: locked, password: 'pw' }), {
    kind: 'info',
    pages: 2,
  });
  const result = await runEditJob({
    kind: 'edit',
    file: locked,
    password: 'pw',
    annotations: [
      { id: 't', page: 1, kind: 'text', text: 'Approved', size: 12, color: 'blue', rect },
    ],
    images: {},
  });
  assert(result.kind === 'edited', result.kind);
  const doc = await PDFDocument.load(new Uint8Array(await result.blob.arrayBuffer()));
  assert(extractPageTextLayer(doc.getPage(1)).includes('Approved'), 'text added');
});

await check('jobs: redaction stages, then the rendered page replaces the original', async () => {
  const staged = await runEditJob({
    kind: 'edit',
    file: await samplePdf(),
    annotations: [{ id: 'r', page: 0, kind: 'redact', rect }],
    images: {},
  });
  assert(staged.kind === 'stage', staged.kind);
  eq(staged.redacted, [0]);
  const final = await runEditJob({
    kind: 'redact',
    pdf: staged.pdf,
    pages: [[0, fakeJpeg(1667, 2222)]],
  });
  assert(final.kind === 'redacted', final.kind);
  const doc = await PDFDocument.load(new Uint8Array(await final.blob.arrayBuffer()));
  eq(extractPageTextLayer(doc.getPage(0)), '');
  assert(extractPageTextLayer(doc.getPage(1)).includes('Second page'), 'page 2 kept');
});

console.log(`pdf-edit: ${passed} checks passed`);

/**
 * Checks the web glue of the image tools and compress-target/-hub (pure functions and the
 * canvas drawing maths with a fake 2D context; the image maths itself is tested in
 * packages/media). Run: bun run --cwd apps/web test
 */
import { DIMENSION_PRESETS } from '@everything/media/image/presets';
import { IDENTITY, type CropRect, type Transform } from '@everything/media/image/edit';
import { PDFDocument, savePdfBytes, type ReencodeJpeg } from '@everything/pdf';
import { unzipSync } from 'fflate';

import { isHeicFile, sizeChange, stem } from '../src/lib/imageFiles';
import { withZip } from '../src/lib/imageZip';
import { WEB_COMPRESSOR } from '../src/tools/compress-hub/lib/route';
import { compressPdfToTarget } from '../src/tools/compress-target/lib/pdfTarget';
import { collageRects, coverPlacement, drawCollage } from '../src/tools/image-collage/lib/draw';
import {
  cropRatio,
  editedName,
  editFormat,
  outputSize,
  typeDimension,
} from '../src/tools/image-edit/lib/options';
import { drawEdited } from '../src/tools/image-edit/lib/render';
import { cleanMethod, photoInfo } from '../src/tools/image-metadata/lib/info';
import { presetsSummary, targetKbFor } from '../src/tools/image-presets/lib/summary';
import { getWebTool } from '../src/tools/registry';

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
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// --- Shared helpers ---------------------------------------------------------

await check('HEIC detection by type or extension', () => {
  return (
    isHeicFile({ name: 'IMG_1.HEIC', type: '' }) &&
    isHeicFile({ name: 'x', type: 'image/heif' }) &&
    !isHeicFile({ name: 'a.jpg', type: 'image/jpeg' })
  );
});
await check('stem and size change text', () => {
  return (
    stem('a.b.jpg') === 'a.b' &&
    stem('.hidden') === '.hidden' &&
    sizeChange(4 * 1024 * 1024, 1024 * 1024) === '4.0 MB → 1.0 MB (75% smaller)' &&
    sizeChange(1000, 2000) === '1000 B → 2.0 KB'
  );
});
await check('withZip dedupes names and zips several outputs', async () => {
  const blob = (s: string) => new Blob([s], { type: 'image/jpeg' });
  const one = await withZip([{ name: 'a.jpg', blob: blob('1') }], 'all.zip');
  const two = await withZip(
    [
      { name: 'a.jpg', blob: blob('1') },
      { name: 'A.jpg', blob: blob('2') },
    ],
    'all.zip',
  );
  if (one.zip || !two.zip) return false;
  const files = unzipSync(new Uint8Array(await two.zip.blob.arrayBuffer()));
  return (
    same(
      two.files.map((f) => f.name),
      ['a.jpg', 'A (1).jpg'],
    ) &&
    new TextDecoder().decode(files['A (1).jpg']) === '2' &&
    two.zip.name === 'all.zip'
  );
});

// --- A fake 2D context that tracks the transform -------------------------------

type M = [number, number, number, number, number, number]; // a b c d e f
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: M, x: number, y: number) => [
  Math.round((m[0] * x + m[2] * y + m[4]) * 1e6) / 1e6,
  Math.round((m[1] * x + m[3] * y + m[5]) * 1e6) / 1e6,
];

function fakeCtx() {
  let m: M = [1, 0, 0, 1, 0, 0];
  const stack: M[] = [];
  const draws: { tl: number[]; tr: number[]; bl: number[]; br: number[] }[] = [];
  const log: string[] = [];
  const ctx = {
    fillStyle: '' as string | CanvasGradient | CanvasPattern,
    save: () => void stack.push(m),
    restore: () => void (m = stack.pop() ?? m),
    scale: (x: number, y: number) => void (m = mul(m, [x, 0, 0, y, 0, 0])),
    translate: (x: number, y: number) => void (m = mul(m, [1, 0, 0, 1, x, y])),
    rotate: (r: number) =>
      void (m = mul(m, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0])),
    drawImage: (_src: unknown, x: number, y: number, w: number, h: number) => {
      draws.push({
        tl: apply(m, x, y),
        tr: apply(m, x + w, y),
        bl: apply(m, x, y + h),
        br: apply(m, x + w, y + h),
      });
      log.push(`draw ${x},${y},${w},${h}`);
    },
    beginPath: () => void log.push('path'),
    roundRect: (x: number, y: number, w: number, h: number, r: number) =>
      void log.push(`rr ${x},${y},${w},${h},${r}`),
    clip: () => void log.push('clip'),
    fill: () => void log.push(`fill ${String(ctx.fillStyle)}`),
    fillRect: (x: number, y: number, w: number, h: number) =>
      void log.push(`fillRect ${String(ctx.fillStyle)} ${x},${y},${w},${h}`),
  };
  return { ctx: ctx as unknown as OffscreenCanvasRenderingContext2D, draws, log };
}

// --- image-edit -----------------------------------------------------------------

const whole = (w: number, h: number): CropRect => ({ originX: 0, originY: 0, width: w, height: h });
const edit = (t: Transform, crop: CropRect, outW: number, outH: number) => {
  const f = fakeCtx();
  drawEdited(f.ctx, {} as CanvasImageSource, 400, 200, t, crop, outW, outH);
  return f.draws[0];
};

await check('edit: identity draws the image as is', () => {
  const d = edit(IDENTITY, whole(400, 200), 400, 200);
  return same(d.tl, [0, 0]) && same(d.br, [400, 200]);
});
await check('edit: rotate right puts the top-left corner at the top-right', () => {
  const d = edit({ ...IDENTITY, rotation: 90 }, whole(200, 400), 200, 400);
  return same(d.tl, [200, 0]) && same(d.br, [0, 400]);
});
await check('edit: mirror after rotating flips the rotated image horizontally', () => {
  const d = edit({ rotation: 90, flipH: true, flipV: false }, whole(200, 400), 200, 400);
  return same(d.tl, [0, 0]) && same(d.br, [200, 400]);
});
await check('edit: crop + scale maps the crop onto the output', () => {
  // Crop the right half (200..400 × 0..200) of an unrotated 400×200 to a 100×100 output.
  const d = edit(IDENTITY, { originX: 200, originY: 0, width: 200, height: 200 }, 100, 100);
  return same(d.tl, [-100, 0]) && same(d.br, [100, 100]);
});
await check('edit: formats, names and resize fields', () => {
  const crop = whole(4000, 3000);
  const r = { on: true, width: '4000', height: '3000', lock: true };
  const typed = typeDimension(r, crop, 'width', '1000');
  const unlocked = typeDimension({ ...r, lock: false }, crop, 'width', '1000');
  return (
    editFormat('image/png') === 'png' &&
    editFormat('image/webp') === 'jpeg' &&
    editedName('IMG.HEIC', 'jpeg') === 'IMG-edited.jpg' &&
    cropRatio('free') === undefined &&
    cropRatio('16:9') === 16 / 9 &&
    same(outputSize(crop, { ...r, on: false }), { width: 4000, height: 3000 }) &&
    same(typed, { on: true, width: '1000', height: '750', lock: true }) &&
    unlocked.height === '3000' &&
    outputSize(crop, { ...r, width: 'x' }) === null
  );
});

// --- image-collage --------------------------------------------------------------

await check('collage: rects use design units and clamp the radius', () => {
  const cells = [
    { x: 0, y: 0, w: 0.5, h: 1 },
    { x: 0.5, y: 0, w: 0.5, h: 1 },
  ];
  // 720 px short edge = 2× design scale: a gap of 8 is 16 px.
  const [a, b] = collageRects(cells, 1440, 720, 8, 400);
  return (
    same(a.rect, { left: 16, top: 16, width: 696, height: 688 }) &&
    b.rect.left === 728 &&
    a.radius === 344
  );
});
await check('collage: cover placement centers and crops', () => {
  const p = coverPlacement(400, 200, { left: 0, top: 0, width: 100, height: 100 });
  return same(p, { left: -50, top: 0, width: 200, height: 100 });
});
await check('collage: draws background, then each clipped cell', () => {
  const f = fakeCtx();
  drawCollage(
    f.ctx,
    100,
    100,
    [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 },
    ],
    [{ source: {} as CanvasImageSource, width: 10, height: 10 }, null],
    { spacing: 0, radius: 0, background: '#000000' },
    '#eee',
  );
  return same(f.log, [
    'fillRect #000000 0,0,100,100',
    'path',
    'rr 0,0,100,50,0',
    'clip',
    'draw 0,-25,100,100',
    'path',
    'rr 0,50,100,50,0',
    'clip',
    'fill #eee',
  ]);
});

// --- image-presets ----------------------------------------------------------------

await check('presets: KB target choice', () => {
  return (
    targetKbFor('50', '') === 50 &&
    targetKbFor('custom', ' 30 ') === 30 &&
    targetKbFor('custom', '0') === null
  );
});
await check('presets: summary wording like the app', () => {
  const blob = (n: number) => ({ size: n });
  const one = presetsSummary([{ width: 600, height: 600, blob: blob(50_000) }], 200_000, 50_000);
  const many = presetsSummary(
    [
      { width: 600, height: 600, blob: blob(1000) },
      { width: 600, height: 600, blob: blob(1000) },
    ],
    4000,
    2000,
  );
  return (
    one.title === '600×600 · 48.8 KB' &&
    one.subtitle === '195 KB → 48.8 KB (75% smaller)' &&
    many.title === '50% smaller (2 images)' &&
    many.subtitle.startsWith('600×600 · ') &&
    DIMENSION_PRESETS.length > 0
  );
});

// --- image-metadata -----------------------------------------------------------------

await check('metadata: format sniffing and clean method', () => {
  const png = photoInfo(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return (
    png.kind === 'png' &&
    same(png.exif, {}) &&
    same(cleanMethod('jpeg'), { kind: 'strip' }) &&
    same(cleanMethod('webp'), { kind: 'reencode', format: 'webp' }) &&
    same(cleanMethod('heic'), { kind: 'reencode', format: 'jpeg' })
  );
});

// --- compress-hub ---------------------------------------------------------------------

await check('hub: photos and PDFs go to web tools, video/audio stay in the app', () => {
  return (
    Object.values(WEB_COMPRESSOR).every((id) => id === null || getWebTool(id) !== undefined) &&
    WEB_COMPRESSOR.image === 'image-convert' &&
    WEB_COMPRESSOR.pdf === 'pdf-compress' &&
    WEB_COMPRESSOR.video === null &&
    WEB_COMPRESSOR.audio === null
  );
});

// --- compress-target (PDF) ------------------------------------------------------------

/** A structurally valid JPEG header with `filler` bytes of "image data" (pdf-lib reads SOF only). */
function fakeJpeg(width: number, height: number, filler: number): Uint8Array {
  const sof = [0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3];
  for (let c = 1; c <= 3; c++) sof.push(c, 0x11, 0);
  const data = Array.from({ length: filler }, (_, i) => (i * 37) & 0x7f);
  return new Uint8Array([0xff, 0xd8, ...sof, 0xff, 0xda, 0, 2, ...data, 0xff, 0xd9]);
}

async function photoPdf(): Promise<File> {
  const doc = await PDFDocument.create();
  const jpg = await doc.embedJpg(fakeJpeg(800, 600, 60_000));
  doc.addPage([800, 600]).drawImage(jpg, { x: 0, y: 0, width: 800, height: 600 });
  return new File([(await savePdfBytes(doc)) as Uint8Array<ArrayBuffer>], 'scan.pdf', {
    type: 'application/pdf',
  });
}

/** Fake re-encoder: the stronger the pass, the smaller the JPEG. */
const passes: number[] = [];
const reencode: ReencodeJpeg = async (_jpeg, { maxEdge }) => {
  passes.push(maxEdge);
  const width = Math.min(800, maxEdge);
  const height = Math.round((width * 3) / 4);
  return { bytes: fakeJpeg(width, height, maxEdge * 10), width, height };
};

await check('compress-target PDF: stops at the first pass that fits', async () => {
  passes.length = 0;
  const file = await photoPdf();
  const r = await compressPdfToTarget({ file, targetBytes: file.size - 30_000 }, reencode);
  return (
    r.kind === 'done' &&
    r.hitTarget &&
    !!r.output &&
    r.output.name === 'scan-compressed.pdf' &&
    r.afterBytes <= file.size - 30_000 &&
    same(passes, [1800])
  );
});
await check('compress-target PDF: impossible target keeps the smallest, with a note', async () => {
  passes.length = 0;
  const file = await photoPdf();
  const r = await compressPdfToTarget({ file, targetBytes: 100 }, reencode);
  return (
    r.kind === 'done' &&
    !r.hitTarget &&
    !!r.output &&
    r.afterBytes < file.size &&
    !!r.note &&
    same(passes, [1800, 1400, 1000, 720, 480])
  );
});
await check('compress-target PDF: no photos → nothing to do, with a note', async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  const file = new File([(await savePdfBytes(doc)) as Uint8Array<ArrayBuffer>], 'text.pdf');
  const r = await compressPdfToTarget({ file, targetBytes: 10 }, reencode);
  return r.kind === 'done' && !r.hitTarget && !r.output && !!r.note;
});

console.log(`image tools: ${passed} checks passed`);

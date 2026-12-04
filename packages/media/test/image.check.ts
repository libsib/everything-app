/**
 * Self-checks for the image maths: presets, KB-target search steps, collage layouts and EXIF.
 * Run: bun run --cwd packages/media test
 * Exits non-zero on the first failure.
 */
import {
  cellRect,
  exportSize,
  fitCanvas,
  layoutsFor,
  MAX_PHOTOS,
  MIN_PHOTOS,
} from '../src/image/collage';
import { detectImageKind, parseJpegExif, sensitiveFields } from '../src/image/exif';
import { formatCoords, toSections } from '../src/image/exif-format';
import {
  kbToBytes,
  longEdgeResize,
  midQuality,
  MIN_EDGE_PX,
  nextEdge,
} from '../src/image/kb-target';
import { centeredCropRect, parseCustomKb } from '../src/image/presets';

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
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
function near(actual: number, expected: number) {
  if (Math.abs(actual - expected) > 1e-9) throw new Error(`expected ${expected}, got ${actual}`);
}

// --- presets / KB target -------------------------------------------------

check('centered crop matches the target ratio', () => {
  eq(centeredCropRect(4000, 3000, 600, 600), {
    originX: 500,
    originY: 0,
    width: 3000,
    height: 3000,
  });
  eq(centeredCropRect(1000, 2000, 600, 750), {
    originX: 0,
    originY: 375,
    width: 1000,
    height: 1250,
  });
  eq(centeredCropRect(0, 0, 600, 600), { originX: 0, originY: 0, width: 1, height: 1 });
});

check('custom KB parsing', () => {
  eq(parseCustomKb(' 42 '), 42);
  eq(parseCustomKb(''), null);
  eq(parseCustomKb('0.5'), null);
  eq(parseCustomKb('abc'), null);
});

check('KB search shrinks the edge and stops at the minimum', () => {
  eq(nextEdge(4000), 2880);
  eq(nextEdge(60), MIN_EDGE_PX);
  eq(nextEdge(MIN_EDGE_PX), null);
  eq(midQuality(0.08, 0.95), 0.515);
  eq(kbToBytes(20), 20_480);
  eq(longEdgeResize(4000, 3000, 1920), { width: 1920, height: null });
  eq(longEdgeResize(3000, 4000, 1920), { width: null, height: 1920 });
});

// --- collage -------------------------------------------------------------

check('every layout has one cell per photo, inside the canvas', () => {
  eq(layoutsFor(MIN_PHOTOS - 1).length, 0);
  eq(layoutsFor(MAX_PHOTOS + 1).length, 0);
  for (let n = MIN_PHOTOS; n <= MAX_PHOTOS; n++) {
    const layouts = layoutsFor(n);
    if (layouts.length === 0) throw new Error(`no layouts for ${n}`);
    for (const l of layouts) {
      eq([l.id, l.cells.length], [l.id, n]);
      const area = l.cells.reduce((s, c) => s + c.w * c.h, 0);
      near(area, 1);
      for (const c of l.cells) {
        if (c.x < -1e-9 || c.y < -1e-9 || c.x + c.w > 1 + 1e-9 || c.y + c.h > 1 + 1e-9) {
          throw new Error(`${l.id} cell outside canvas`);
        }
      }
    }
  }
});

check('cellRect leaves equal gutters and margins', () => {
  // Two side-by-side cells on 100×50 with gap 10: margins and gutter are all 10.
  const [a, b] = layoutsFor(2)[0].cells;
  eq(cellRect(a, 100, 50, 10), { left: 10, top: 10, width: 35, height: 30 });
  eq(cellRect(b, 100, 50, 10), { left: 55, top: 10, width: 35, height: 30 });
});

check('export and preview sizes keep the aspect', () => {
  eq(exportSize('9:16'), { width: 1215, height: 2160 });
  eq(exportSize('16:9'), { width: 2160, height: 1215 });
  eq(fitCanvas('1:1', 300, 200), { width: 200, height: 200 });
});

// --- EXIF ----------------------------------------------------------------

/** Minimal little-endian JPEG: APP1 Exif with Make="Acme" and Orientation=6. */
function sampleJpeg(): Uint8Array {
  const hex = (s: string) => (s.replace(/\s+/g, '').match(/../g) ?? []).map((h) => parseInt(h, 16));
  const tiff = hex(
    [
      '4949 2a00 08000000', // "II", 42, IFD0 at offset 8
      '0200', // 2 entries
      '0f01 0200 05000000 26000000', // Make: ASCII × 5 at offset 38
      '1201 0300 01000000 06000000', // Orientation: SHORT = 6
      '00000000', // no next IFD
      '41636d6500', // "Acme\0"
    ].join(''),
  );
  const exif = [...hex('457869660000'), ...tiff]; // "Exif\0\0"
  const len = exif.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 0xff, ...exif, 0xff, 0xd9]);
}

check('image kind sniffing', () => {
  eq(detectImageKind(sampleJpeg()), 'jpeg');
  eq(detectImageKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png');
  eq(detectImageKind(new Uint8Array([1, 2, 3])), 'unknown');
});

check('EXIF tags are read and flagged', () => {
  const info = parseJpegExif(sampleJpeg());
  eq(info, { make: 'Acme', orientation: 6 });
  eq(sensitiveFields(info), ['Camera']);
  eq(toSections(info), [
    { title: 'Camera', rows: [{ label: 'Make', value: 'Acme' }] },
    { title: 'Other', rows: [{ label: 'Orientation', value: 'Rotated 90°' }] },
  ]);
});

check('malformed EXIF never throws', () => {
  const bytes = sampleJpeg().slice(0, 20);
  eq(parseJpegExif(bytes), {});
  eq(parseJpegExif(new Uint8Array()), {});
});

check('coordinates format with hemispheres', () => {
  eq(formatCoords({ latitude: -33.8688, longitude: 151.2093 }), '33.86880° S, 151.20930° E');
});

console.log(`\n${passed} checks passed`);

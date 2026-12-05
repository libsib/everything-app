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
import { convertedName, maxEdgePx, qualityValue } from '../src/image/convert';
import {
  centeredCrop,
  clampCrop,
  cropFor,
  dragCrop,
  IDENTITY,
  keepAspect,
  MIN_CROP_PX,
  parseDimension,
  rotateBy,
} from '../src/image/edit';
import {
  detectImageKind,
  parseJpegExif,
  sensitiveFields,
  stripJpegMetadata,
} from '../src/image/exif';
import { formatCoords, osmUrl, toSections } from '../src/image/exif-format';
import {
  kbToBytes,
  longEdgeResize,
  MAX_JPEG_QUALITY,
  midQuality,
  MIN_EDGE_PX,
  MIN_JPEG_QUALITY,
  nextEdge,
  searchKbTarget,
  type KbEncoder,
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

check('OpenStreetMap link', () => {
  eq(
    osmUrl({ latitude: 48.858844, longitude: 2.294351 }),
    'https://www.openstreetmap.org/?mlat=48.858844&mlon=2.294351#map=16/48.858844/2.294351',
  );
});

// --- EXIF stripping --------------------------------------------------------

/** SOI, APP0 JFIF, APP1 Exif (Make + Orientation), COM, APP13, a fake SOS with data, EOI. */
function photoWithMetadata(): Uint8Array {
  const sample = sampleJpeg();
  const app1 = sample.subarray(2, sample.length - 2);
  const seg = (marker: number, body: number[]) => [0xff, marker, 0, body.length + 2, ...body];
  return new Uint8Array([
    0xff,
    0xd8,
    ...seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0]), // APP0 "JFIF"
    ...app1,
    ...seg(0xfe, [0x68, 0x69]), // COM "hi"
    ...seg(0xed, [1, 2, 3]), // APP13 (IPTC)
    ...seg(0xdb, [9, 9]), // DQT (kept)
    ...seg(0xda, [7]), // SOS header
    0x12,
    0xff,
    0x00,
    0x34, // entropy-coded data with a stuffed 0xFF
    0xff,
    0xd9,
  ]);
}

check('stripping drops EXIF, comments and IPTC but keeps the pixels and orientation', () => {
  const input = photoWithMetadata();
  eq(parseJpegExif(input).make, 'Acme');
  const out = stripJpegMetadata(input);
  if (!out) throw new Error('expected output');
  const info = parseJpegExif(out);
  eq(info, { orientation: 6 });
  eq(sensitiveFields(info), []);
  const hex = Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('');
  if (hex.includes('6869') || hex.includes('ffed')) throw new Error('COM/APP13 left in');
  if (!hex.includes('ffe000074a46494600')) throw new Error('APP0 missing');
  if (!hex.endsWith('ffdb00040909ffda000307' + '12ff0034ffd9')) throw new Error('scan changed');
});

check('stripping a photo without orientation adds no EXIF', () => {
  const seg = (marker: number, body: number[]) => [0xff, marker, 0, body.length + 2, ...body];
  const input = new Uint8Array([
    0xff,
    0xd8,
    ...seg(0xfe, [1]),
    ...seg(0xda, [7]),
    0x55,
    0xff,
    0xd9,
  ]);
  eq(
    Array.from(stripJpegMetadata(input) ?? []),
    [0xff, 0xd8, 0xff, 0xda, 0, 3, 7, 0x55, 0xff, 0xd9],
  );
});

check('stripping rejects non-JPEG and truncated input', () => {
  eq(stripJpegMetadata(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), null);
  eq(stripJpegMetadata(photoWithMetadata().slice(0, 30)), null);
});

// --- KB-target search loop ---------------------------------------------------

type Fake = { id: number; edge: number; quality: number; size: number };

/** Fake encoder: bytes grow with the edge² and the quality, like a real JPEG. */
function fakeEncoder() {
  const live = new Set<number>();
  let id = 0;
  const calls: [number, number][] = [];
  return {
    live,
    calls,
    encoder: {
      async encode(edge: number, quality: number): Promise<Fake> {
        calls.push([edge, quality]);
        const c = { id: id++, edge, quality, size: Math.round(edge * edge * (0.05 + quality)) };
        live.add(c.id);
        return c;
      },
      discard(c: Fake) {
        if (!live.delete(c.id)) throw new Error(`discarded ${c.id} twice`);
      },
    },
  };
}

async function checkAsync(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n     ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}

await checkAsync('KB search: already small enough at top quality', async () => {
  const f = fakeEncoder();
  const r = await searchKbTarget(100, 1_000_000, f.encoder);
  eq([r.metTarget, r.candidate.quality, r.candidate.edge], [true, MAX_JPEG_QUALITY, 100]);
  eq([...f.live], [r.candidate.id]);
});

await checkAsync('KB search: binary-searches quality at full size', async () => {
  const f = fakeEncoder();
  const target = 1000 * 1000 * 0.5;
  const r = await searchKbTarget(1000, target, f.encoder);
  if (!r.metTarget || r.candidate.size > target) throw new Error('should fit');
  if (r.candidate.edge !== 1000) throw new Error('should keep the full size');
  if (r.candidate.quality < 0.4) throw new Error(`quality too low: ${r.candidate.quality}`);
  eq([...f.live], [r.candidate.id]);
});

await checkAsync('KB search: shrinks the edge when the lowest quality is too big', async () => {
  const f = fakeEncoder();
  const target = 300 * 300 * 0.5;
  const r = await searchKbTarget(4000, target, f.encoder);
  if (!r.metTarget || r.candidate.size > target) throw new Error('should fit');
  if (r.candidate.edge >= 4000) throw new Error('should shrink');
  eq([...f.live], [r.candidate.id]);
});

await checkAsync('KB search: impossible target returns the smallest try', async () => {
  const f = fakeEncoder();
  const r = await searchKbTarget(200, 10, f.encoder);
  eq([r.metTarget, r.candidate.edge, r.candidate.quality], [false, MIN_EDGE_PX, MIN_JPEG_QUALITY]);
  eq([...f.live], [r.candidate.id]);
});

await checkAsync('KB search: an encoder error frees what it held', async () => {
  const f = fakeEncoder();
  let n = 0;
  const failing: KbEncoder<Fake> = {
    encode: async (edge: number, q: number) => {
      if (++n === 3) throw new Error('boom');
      return f.encoder.encode(edge, q);
    },
    discard: f.encoder.discard,
  };
  let threw = false;
  try {
    await searchKbTarget(4000, 10, failing);
  } catch {
    threw = true;
  }
  eq([threw, f.live.size], [true, 0]);
});

// --- Edit geometry -----------------------------------------------------------

check('rotate/flip and centered crops', () => {
  eq(rotateBy({ rotation: 0, flipH: true, flipV: false }, 90), {
    rotation: 90,
    flipH: false,
    flipV: true,
  });
  eq(rotateBy(IDENTITY, -90).rotation, 270);
  eq(cropFor(4000, 3000, { ...IDENTITY, rotation: 90 }, '1:1'), {
    originX: 0,
    originY: 500,
    width: 3000,
    height: 3000,
  });
  eq(centeredCrop(100, 50), { originX: 0, originY: 0, width: 100, height: 50 });
});

check('free crop: move and edge handles stay inside the image', () => {
  const start = { originX: 10, originY: 10, width: 50, height: 40 };
  eq(dragCrop(start, 'move', 100, -100, 100, 80), {
    originX: 50,
    originY: 0,
    width: 50,
    height: 40,
  });
  eq(dragCrop(start, 'se', 1000, 1000, 100, 80), {
    originX: 10,
    originY: 10,
    width: 90,
    height: 70,
  });
  eq(dragCrop(start, 'w', 1000, 0, 100, 80), {
    originX: 60 - MIN_CROP_PX,
    originY: 10,
    width: MIN_CROP_PX,
    height: 40,
  });
  eq(dragCrop(start, 'n', 0, -50, 100, 80).originY, 0);
});

check('ratio crop: corners keep the ratio, edges do nothing', () => {
  const start = { originX: 0, originY: 0, width: 40, height: 40 };
  eq(dragCrop(start, 'se', 30, 5, 100, 60, 1), { originX: 0, originY: 0, width: 60, height: 60 });
  eq(dragCrop(start, 'e', 30, 0, 100, 60, 1), start);
  const r = dragCrop(
    { originX: 50, originY: 20, width: 40, height: 20 },
    'nw',
    -100,
    -100,
    100,
    60,
    2,
  );
  eq(r, { originX: 10, originY: 0, width: 80, height: 40 });
});

check('clamp, typed sizes and aspect-locked resize', () => {
  eq(clampCrop({ originX: -5, originY: 90, width: 30.4, height: 20 }, 100, 100), {
    originX: 0,
    originY: 80,
    width: 30,
    height: 20,
  });
  eq(parseDimension(' 640 '), 640);
  eq(parseDimension('0'), null);
  eq(parseDimension('12.5'), null);
  eq(parseDimension('99999'), null);
  eq(keepAspect(4000, 3000, 'width', 1000), { width: 1000, height: 750 });
  eq(keepAspect(4000, 3000, 'height', 300), { width: 400, height: 300 });
});

// --- Convert options ---------------------------------------------------------

check('convert options and names', () => {
  eq(maxEdgePx('orig'), undefined);
  eq(maxEdgePx('1080'), 1080);
  eq(qualityValue('high'), 0.92);
  eq(convertedName('holiday.photo.HEIC', 'webp'), 'holiday.photo.webp');
  eq(convertedName('noext', 'jpeg'), 'noext.jpg');
});

console.log(`\n${passed} checks passed`);

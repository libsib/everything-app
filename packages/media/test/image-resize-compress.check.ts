/**
 * Self-checks for the image compress and resize maths (image/compress, image/resize,
 * image/social) and that image/presets reads its social sizes from the shared table.
 * Run: bun run --cwd packages/media test
 * Exits non-zero on the first failure.
 */
import {
  batchTotals,
  clampQualityPct,
  COMPRESS_PRESETS,
  compressedName,
  compressFormat,
  compressOutcome,
  presetForPct,
  qualityApplies,
  qualityFromPct,
  sourceFormat,
  stepQualityPct,
} from '../src/image/compress';
import { DIMENSION_PRESETS } from '../src/image/presets';
import {
  containSize,
  fitLongEdge,
  fitRect,
  isHexColor,
  parsePercent,
  percentSize,
  pixelSize,
  placeImage,
  planResize,
  resizedName,
  sizeAllowed,
  SOCIAL_SIZES,
  socialSize,
  socialSizeLabel,
} from '../src/image/resize';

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
function ok(v: unknown, msg = 'expected truthy') {
  if (!v) throw new Error(msg);
}

// --- compress ---

check('quality slider is clamped to 10..95 and maps to 0..1', () => {
  eq(clampQualityPct(3), 10);
  eq(clampQualityPct(100), 95);
  eq(clampQualityPct(72.4), 72);
  eq(clampQualityPct(Number.NaN), 72);
  eq(qualityFromPct(50), 0.5);
  eq(stepQualityPct(93, 1), 95);
  eq(stepQualityPct(12, -1), 10);
});

check('presets are ordered small → high and match the slider', () => {
  const pcts = COMPRESS_PRESETS.map((p) => p.pct);
  eq(
    [...pcts].sort((a, b) => a - b),
    pcts,
  );
  for (const p of COMPRESS_PRESETS) eq(presetForPct(p.pct), p.value);
  eq(presetForPct(51), null);
});

check('source format from MIME, then extension', () => {
  eq(sourceFormat('x.bin', 'image/png'), 'png');
  eq(sourceFormat('IMG.JPEG'), 'jpeg');
  eq(sourceFormat('a.webp', ''), 'webp');
  eq(sourceFormat('a.heic', 'image/heic'), 'other');
});

check('keep format keeps JPEG/PNG/WebP; others and unsupported WebP become JPEG', () => {
  eq(compressFormat('keep', 'png', true), 'png');
  eq(compressFormat('keep', 'other', true), 'jpeg');
  eq(compressFormat('keep', 'webp', false), 'jpeg');
  eq(compressFormat('webp', 'png', true), 'webp');
  eq(compressFormat('webp', 'png', false), 'jpeg');
  eq(compressFormat('jpeg', 'webp', true), 'jpeg');
  ok(!qualityApplies('png'));
  ok(qualityApplies('webp'));
});

check('no gain keeps the original', () => {
  eq(compressOutcome(1000, 400), { keptOriginal: false, finalBytes: 400, savedPct: 60 });
  eq(compressOutcome(1000, 1000), { keptOriginal: true, finalBytes: 1000, savedPct: 0 });
  eq(compressOutcome(1000, 1500), { keptOriginal: true, finalBytes: 1000, savedPct: 0 });
  // Unknown original size: use the new file.
  eq(compressOutcome(0, 500).keptOriginal, false);
});

check('batch totals count kept originals as unchanged', () => {
  eq(
    batchTotals([
      { originalBytes: 1000, finalBytes: 250 },
      { originalBytes: 1000, finalBytes: 1000 },
    ]),
    { before: 2000, after: 1250, savedPct: 38 },
  );
  eq(batchTotals([]), { before: 0, after: 0, savedPct: 0 });
});

check('compressed names', () => {
  eq(compressedName('IMG_1.HEIC', 'jpeg'), 'IMG_1-compressed.jpg');
  eq(compressedName('a.b.png', 'webp'), 'a.b-compressed.webp');
  eq(compressedName('.png', 'png'), '.png-compressed.png');
});

// --- resize ---

check('social table: unique ids, sane sizes, lookup and label', () => {
  eq(new Set(SOCIAL_SIZES.map((s) => s.id)).size, SOCIAL_SIZES.length);
  ok(SOCIAL_SIZES.every((s) => sizeAllowed(s)));
  eq(socialSize('instagram-story'), {
    id: 'instagram-story',
    platform: 'Instagram',
    label: 'Story',
    width: 1080,
    height: 1920,
  });
  eq(socialSizeLabel(socialSize('youtube-thumbnail')), 'YouTube Thumbnail · 1280×720');
});

check('image-presets reads WhatsApp and Instagram from the social table', () => {
  const wa = DIMENSION_PRESETS.find((p) => p.id === 'whatsapp');
  const ig = DIMENSION_PRESETS.find((p) => p.id === 'instagram');
  eq([wa?.width, wa?.height, wa?.sizeLabel], [640, 640, '640×640']);
  eq([ig?.width, ig?.height, ig?.sizeLabel], [1080, 1350, '1080×1350']);
});

check('percent: parse and scale', () => {
  eq(parsePercent('50'), 50);
  eq(parsePercent(' 12.5 '), 12.5);
  eq(parsePercent('0'), null);
  eq(parsePercent('401'), null);
  eq(parsePercent('abc'), null);
  eq(parsePercent(''), null);
  eq(percentSize(4000, 3000, 25), { width: 1000, height: 750 });
  eq(percentSize(3, 3, 1), { width: 1, height: 1 });
});

check('pixels: keep aspect derives or fits a box; free mode stretches', () => {
  const src = { width: 4000, height: 3000 };
  eq(pixelSize(src, 1000, null, true), { width: 1000, height: 750 });
  eq(pixelSize(src, null, 600, true), { width: 800, height: 600 });
  eq(pixelSize(src, 1000, 1000, true), { width: 1000, height: 750 });
  eq(pixelSize(src, 1000, 1000, false), { width: 1000, height: 1000 });
  eq(pixelSize(src, 1000, null, false), { width: 1000, height: 3000 });
  eq(pixelSize(src, null, null, true), null);
});

check('long edge and contain', () => {
  eq(fitLongEdge(4000, 3000, 1000), { width: 1000, height: 750 });
  eq(fitLongEdge(800, 600, 1000), { width: 800, height: 600 });
  eq(containSize({ width: 100, height: 50 }, { width: 300, height: 300 }), {
    width: 300,
    height: 150,
  });
});

check('fit: letterbox rect is centred and inside the canvas', () => {
  eq(fitRect({ width: 4000, height: 3000 }, { width: 1080, height: 1920 }), {
    x: 0,
    y: 555,
    width: 1080,
    height: 810,
  });
  const p = placeImage({ width: 1000, height: 1000 }, { width: 1500, height: 500 }, 'fit');
  eq(p, {
    kind: 'fit',
    rect: { x: 500, y: 0, width: 500, height: 500 },
    target: { width: 1500, height: 500 },
    letterboxed: true,
  });
  const same = placeImage({ width: 2000, height: 1000 }, { width: 1600, height: 800 }, 'fit');
  ok(same.kind === 'fit' && !same.letterboxed);
});

check('fill: centre crop with the target aspect', () => {
  const p = placeImage({ width: 4000, height: 3000 }, { width: 1080, height: 1080 }, 'fill');
  eq(p, {
    kind: 'fill',
    crop: { originX: 500, originY: 0, width: 3000, height: 3000 },
    target: { width: 1080, height: 1080 },
  });
});

check('size limits and colours', () => {
  ok(sizeAllowed({ width: 8192, height: 1 }));
  ok(!sizeAllowed({ width: 8193, height: 10 }));
  ok(!sizeAllowed({ width: 0, height: 10 }));
  ok(isHexColor('#FFFFFF'));
  ok(isHexColor('#0a0B0c'));
  ok(!isHexColor('#FFF'));
  ok(!isHexColor('red'));
  ok(!isHexColor('#GGGGGG'));
});

check('resized names', () => {
  eq(
    resizedName('trip.final.png', { width: 1080, height: 1350 }, '.jpg'),
    'trip.final-1080x1350.jpg',
  );
  eq(resizedName('noext', { width: 10, height: 20 }, '.png'), 'noext-10x20.png');
});

check('planResize: social, pixels, percent, errors', () => {
  const src = { width: 4000, height: 3000 };
  const story = planResize(src, {
    mode: 'social',
    sizeId: 'instagram-story',
    fit: 'fill',
    background: '#000000',
  });
  eq(story.ok && story.target, { width: 1080, height: 1920 });
  const px = planResize(src, { mode: 'pixels', width: 800, height: null, keepAspect: true });
  eq(px.ok && px.placement, {
    kind: 'fit',
    rect: { x: 0, y: 0, width: 800, height: 600 },
    target: { width: 800, height: 600 },
    letterboxed: false,
  });
  const big = planResize(src, { mode: 'percent', percent: 300 });
  ok(!big.ok && big.message.includes('8192'));
  eq(planResize(src, { mode: 'pixels', width: null, height: null, keepAspect: false }).ok, false);
});

console.log(`\nimage resize/compress: ${passed} checks passed`);

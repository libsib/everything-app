/**
 * Self-checks for the pure crop/rotate math (the repo has no test runner).
 * Run: bun src/features/video-crop/lib/__tests__/args.check.ts
 * Exits non-zero on the first failure.
 */
import {
  ASPECT_PRESETS,
  ASPECT_RATIOS,
  blurBackgroundSize,
  blurRadius,
  buildCropArgs,
  buildFilterGraph,
  coverSize,
  orientFilters,
  outputSuffix,
  parseDisplaySize,
  planFrame,
  previewLayout,
  ROTATIONS,
  type CropOptions,
  type CropPosition,
  type FitMode,
  type MaxShortSide,
  type PadBackground,
  type Rect,
  type Size,
} from '../args';

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}\n     ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const isEven = (n: number) => Number.isInteger(n) && n % 2 === 0;
const evenSize = (s: Size, what: string) => {
  assert(isEven(s.width) && isEven(s.height), `${what} not even: ${s.width}×${s.height}`);
  assert(s.width >= 2 && s.height >= 2, `${what} too small: ${s.width}×${s.height}`);
};
const evenRect = (r: Rect, what: string) => {
  evenSize(r, what);
  assert(isEven(r.x) && isEven(r.y), `${what} offset not even: ${r.x},${r.y}`);
};
const near = (a: number, b: number, tol: number, what: string) =>
  assert(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (tol ${tol})`);

const base = (o: Partial<CropOptions>): CropOptions => ({
  aspect: '9:16',
  fit: 'crop',
  background: 'blur',
  position: 'center',
  rotation: 0,
  flipH: false,
  flipV: false,
  maxShortSide: 1080,
  ...o,
});

// --- matrix: sources × presets × fit × rotation × cap -------------------------------------
const SOURCES: Record<string, Size> = {
  'landscape 1920x1080': { width: 1920, height: 1080 },
  'portrait 1080x1920': { width: 1080, height: 1920 },
  'landscape 4K': { width: 3840, height: 2160 },
  'portrait 2160x3840': { width: 2160, height: 3840 },
  'square 720': { width: 720, height: 720 },
  'small odd 637x359': { width: 637, height: 359 },
  'small portrait 480x854': { width: 480, height: 854 },
  'tiny 64x36': { width: 64, height: 36 },
};
const FITS: FitMode[] = ['crop', 'pad'];
const BGS: PadBackground[] = ['blur', 'black', 'white'];
const POSITIONS: CropPosition[] = ['start', 'center', 'end'];
const CAPS: MaxShortSide[] = [1080, 720];

for (const [srcName, display] of Object.entries(SOURCES)) {
  for (const { value: aspect } of ASPECT_PRESETS) {
    for (const fit of FITS) {
      for (const rotation of ROTATIONS) {
        for (const maxShortSide of CAPS) {
          for (const position of POSITIONS) {
            for (const background of BGS) {
              if (fit === 'crop' && background !== 'blur') continue;
              if (fit === 'pad' && position !== 'center') continue;
              const o = base({ aspect, fit, rotation, maxShortSide, position, background });
              const name = `${srcName} ${aspect} ${fit}/${background} rot${rotation} ${position} cap${maxShortSide}`;
              check(name, () => {
                const plan = planFrame(display, o);
                const src = plan.source;
                const quarter = rotation === 90 || rotation === 270;
                assert(
                  src.width === (quarter ? display.height : display.width) &&
                    src.height === (quarter ? display.width : display.height),
                  'rotated source size',
                );

                const out = plan.output;
                evenSize(out, 'output');
                assert(
                  Math.min(out.width, out.height) <= maxShortSide,
                  `short side ${Math.min(out.width, out.height)} > cap`,
                );
                // No upscaling beyond rounding.
                assert(
                  Math.min(out.width, out.height) <= Math.min(src.width, src.height) + 2 ||
                    plan.kind === 'pad',
                  'crop output upscaled',
                );

                const target =
                  aspect === 'original'
                    ? src.width / src.height
                    : ASPECT_RATIOS[aspect][0] / ASPECT_RATIOS[aspect][1];
                // Output ratio matches the preset within 2px of rounding.
                near(out.width, out.height * target, 2 * Math.max(1, target) + 0.01, 'out ratio');

                if (plan.kind === 'crop') {
                  assert(fit === 'crop' || aspect === 'original', 'kind');
                  const c = plan.crop;
                  evenRect(c, 'crop');
                  assert(c.x + c.width <= src.width, 'crop exceeds width');
                  assert(c.y + c.height <= src.height, 'crop exceeds height');
                  // One side is (almost) the full source side.
                  assert(
                    c.width >= src.width - 1 || c.height >= src.height - 1,
                    'crop does not fill one side',
                  );
                  near(c.width, c.height * target, 2 * Math.max(1, target) + 0.01, 'crop ratio');
                  if (position === 'start') assert(c.x === 0 && c.y === 0, 'start offset');
                  if (position === 'end') {
                    assert(src.width - (c.x + c.width) <= 1, 'end x');
                    assert(src.height - (c.y + c.height) <= 1, 'end y');
                  }
                } else {
                  const v = plan.video;
                  evenRect(v, 'fitted video');
                  assert(v.x + v.width <= out.width, 'video exceeds canvas width');
                  assert(v.y + v.height <= out.height, 'video exceeds canvas height');
                  assert(
                    v.width >= out.width - 2 || v.height >= out.height - 2,
                    'fitted video touches neither side',
                  );
                  near(v.width / v.height, src.width / src.height, 0.06, 'fitted ratio');
                  near(v.x, (out.width - v.width) / 2, 1, 'centred x');
                  near(v.y, (out.height - v.height) / 2, 1, 'centred y');
                  if (background === 'blur') {
                    const small = blurBackgroundSize(out);
                    evenSize(small, 'blur small');
                    const cover = coverSize(src, small);
                    evenSize(cover, 'blur cover');
                    assert(cover.width >= small.width && cover.height >= small.height, 'cover');
                    const r = blurRadius(small);
                    // boxblur limit for luma and half-size chroma planes.
                    assert(2 * r <= Math.ceil(Math.min(small.width, small.height) / 2), 'radius');
                  }
                }

                const graph = buildFilterGraph(plan, o);
                assert(graph.startsWith('[0:v:0]') && graph.endsWith('[vout]'), 'graph ends');
                for (const n of graph.match(/\d+/g) ?? []) {
                  assert(Number.isFinite(Number(n)), 'NaN in graph');
                }
                assert(!/NaN|undefined|Infinity/.test(graph), `bad graph ${graph}`);
                if (quarter) assert(graph.includes('transpose='), 'missing transpose');
                if (plan.kind === 'pad' && background === 'blur') {
                  assert(graph.includes('split=2') && graph.includes('overlay='), 'blur graph');
                }
                if (plan.kind === 'pad' && background !== 'blur') {
                  assert(graph.includes(`color=${background}`), 'pad colour');
                }
                assert(outputSuffix(o).startsWith('-'), 'suffix');

                const layout = previewLayout(plan);
                for (const k of ['x', 'y', 'width', 'height'] as const) {
                  const vals = [layout.video[k], layout.keep?.[k] ?? 0];
                  for (const val of vals) assert(val >= 0 && val <= 1, `layout ${k} out of range`);
                }
              });
            }
          }
        }
      }
    }
  }
}

// --- exact expectations ------------------------------------------------------------------
check('landscape 1080p → 9:16 crop: centred 606×1080, never upscaled', () => {
  const plan = planFrame({ width: 1920, height: 1080 }, base({ aspect: '9:16' }));
  assert(plan.kind === 'crop', 'kind');
  assert(plan.crop.width === 606 && plan.crop.height === 1080, `crop ${JSON.stringify(plan.crop)}`);
  assert(plan.crop.x === 656 && plan.crop.y === 0, `offset ${plan.crop.x}`);
  assert(plan.output.width === 606 && plan.output.height === 1078, JSON.stringify(plan.output));
});

check('portrait 4K → 9:16 crop is exactly 1080×1920', () => {
  const plan = planFrame({ width: 2160, height: 3840 }, base({ aspect: '9:16' }));
  assert(plan.output.width === 1080 && plan.output.height === 1920, JSON.stringify(plan.output));
});

check('portrait 1080×1920 → 16:9 pad is 1920×1080 with centred 608×1080', () => {
  const plan = planFrame({ width: 1080, height: 1920 }, base({ aspect: '16:9', fit: 'pad' }));
  assert(plan.kind === 'pad', 'kind');
  assert(plan.output.width === 1920 && plan.output.height === 1080, JSON.stringify(plan.output));
  assert(plan.video.width === 608 && plan.video.height === 1080, JSON.stringify(plan.video));
  assert(plan.video.x === 656 && plan.video.y === 0, JSON.stringify(plan.video));
});

check('landscape 1920×1080 rotated 90° → 9:16 is a no-crop 1080×1920', () => {
  const o = base({ aspect: '9:16', rotation: 90 });
  const plan = planFrame({ width: 1920, height: 1080 }, o);
  assert(plan.kind === 'crop', 'kind');
  assert(plan.crop.width === 1080 && plan.crop.height === 1920, JSON.stringify(plan.crop));
  assert(
    buildFilterGraph(plan, o) === '[0:v:0]transpose=clock,setsar=1,format=yuv420p[vout]',
    buildFilterGraph(plan, o),
  );
});

check('720 cap on 1080p landscape original', () => {
  const plan = planFrame(
    { width: 1920, height: 1080 },
    base({ aspect: 'original', maxShortSide: 720 }),
  );
  assert(plan.output.width === 1280 && plan.output.height === 720, JSON.stringify(plan.output));
});

check('crop position start/end on landscape → 1:1', () => {
  const start = planFrame(
    { width: 1920, height: 1080 },
    base({ aspect: '1:1', position: 'start' }),
  );
  const end = planFrame({ width: 1920, height: 1080 }, base({ aspect: '1:1', position: 'end' }));
  assert(start.kind === 'crop' && end.kind === 'crop', 'kind');
  assert(start.crop.x === 0 && end.crop.x === 840, `${start.crop.x} ${end.crop.x}`);
});

check('blur graph shape', () => {
  const o = base({ aspect: '9:16', fit: 'pad', background: 'blur' });
  const plan = planFrame({ width: 1920, height: 1080 }, o);
  const g = buildFilterGraph(plan, o);
  assert(
    g ===
      '[0:v:0]split=2[bgsrc][fgsrc];' +
        '[bgsrc]scale=854:480,crop=270:480,boxblur=12:2,scale=1080:1920,setsar=1[bg];' +
        '[fgsrc]scale=1080:608,setsar=1[fg];' +
        '[bg][fg]overlay=0:656,format=yuv420p[vout]',
    g,
  );
});

check('orient filters', () => {
  const f = (rotation: 0 | 90 | 180 | 270, flipH = false, flipV = false) =>
    orientFilters({ rotation, flipH, flipV }).join(',');
  assert(f(0) === '', f(0));
  assert(f(90) === 'transpose=clock', f(90));
  assert(f(270) === 'transpose=cclock', f(270));
  assert(f(180) === 'hflip,vflip', f(180));
  assert(f(180, true) === 'vflip', f(180, true));
  assert(f(90, true, true) === 'transpose=clock,hflip,vflip', f(90, true, true));
});

check('args: audio copy vs aac and encoder settings', () => {
  const o = base({});
  const plan = planFrame({ width: 1920, height: 1080 }, o);
  const copy = buildCropArgs('/in.mp4', '/out.mp4', plan, o, 'copy');
  const aac = buildCropArgs('/in.mp4', '/out.mp4', plan, o, 'aac');
  const s = copy.join(' ');
  assert(s.includes('-map [vout] -map 0:a:0?'), 'maps');
  assert(s.includes('-c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p'), 'encoder');
  assert(s.includes('-c:a copy') && !s.includes('aac'), 'copy');
  assert(aac.join(' ').includes('-c:a aac -b:a 192k'), 'aac');
  assert(copy[copy.length - 1] === '/out.mp4' && copy.includes('/in.mp4'), 'paths');
});

check('parseDisplaySize: output stream wins (autorotated)', () => {
  const log = [
    "Input #0, mov,mp4,m4a,3gp,3g2,mj2, from '/x.mp4':",
    '  Stream #0:0[0x1](eng): Video: h264 (High) (avc1 / 0x31637661), yuv420p(tv, bt709, progressive), 1920x1080, 17000 kb/s, 30 fps',
    '      Side data:',
    '        displaymatrix: rotation of -90.00 degrees',
    "Output #0, null, to 'pipe:':",
    '  Stream #0:0(eng): Video: wrapped_avframe, yuv420p(tv, bt709, progressive), 1080x1920 [SAR 1:1 DAR 9:16], q=2-31, 200 kb/s, 30 fps, 30 tbn',
  ].join('\n');
  const s = parseDisplaySize(log);
  assert(s?.width === 1080 && s.height === 1920, JSON.stringify(s));
});

check('parseDisplaySize: input + rotation fallback', () => {
  const log = [
    '  Stream #0:0[0x1](eng): Video: hevc (Main) (hvc1 / 0x31637668), yuv420p(tv), 3840x2160, 40000 kb/s',
    '      Side data:',
    '        displaymatrix: rotation of 90.00 degrees',
    'At least one output file must be specified',
  ].join('\n');
  const s = parseDisplaySize(log);
  assert(s?.width === 2160 && s.height === 3840, JSON.stringify(s));
  const plain = parseDisplaySize('  Stream #0:0: Video: vp9, yuv420p(tv), 640x360, SAR 1:1');
  assert(plain?.width === 640 && plain.height === 360, JSON.stringify(plain));
  assert(parseDisplaySize('garbage') === null, 'garbage');
});

console.log(`ok   ${passed} checks passed`);

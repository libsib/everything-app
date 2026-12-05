/**
 * Checks the web glue of image-compress, image-resize and audio-volume (command planning,
 * resize planning and drawing with a fake 2D context; the maths is tested in packages/media).
 * Run: bun run --cwd apps/web test
 */
import { getWebTool } from '../src/tools/registry';
import { planVolume } from '../src/tools/audio-volume/lib/plan';
import { drawPlan, planResize, type DrawContext } from '../src/tools/image-resize/lib/plan';

let passed = 0;
function check(name: string, fn: () => unknown) {
  try {
    const ok = fn();
    if (ok === false) throw new Error('returned false');
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function eq(a: unknown, b: unknown) {
  if (!same(a, b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

check('the three tools are registered', () => {
  eq(
    ['image-compress', 'image-resize', 'audio-volume'].every((id) => Boolean(getWebTool(id))),
    true,
  );
});

// --- image-resize ---

check('resize plan: social fill crops, fit letterboxes', () => {
  const src = { width: 4000, height: 3000 };
  const fill = planResize(src, {
    mode: 'social',
    sizeId: 'instagram-story',
    fit: 'fill',
    background: '#000000',
  });
  eq(fill.ok && fill.target, { width: 1080, height: 1920 });
  eq(fill.ok && fill.placement.kind, 'fill');
  const fit = planResize(src, {
    mode: 'social',
    sizeId: 'instagram-story',
    fit: 'fit',
    background: '#000000',
  });
  eq(fit.ok && fit.placement.kind === 'fit' && fit.placement.rect, {
    x: 0,
    y: 555,
    width: 1080,
    height: 810,
  });
});

check('resize plan: pixels, percent and limits', () => {
  const src = { width: 4000, height: 3000 };
  const px = planResize(src, { mode: 'pixels', width: 800, height: null, keepAspect: true });
  eq(px.ok && px.target, { width: 800, height: 600 });
  eq(px.ok && px.placement.kind === 'fit' && px.placement.rect, {
    x: 0,
    y: 0,
    width: 800,
    height: 600,
  });
  const pct = planResize(src, { mode: 'percent', percent: 300 });
  eq(pct.ok, false);
  eq(!pct.ok && pct.message.includes('too large'), true);
  eq(planResize(src, { mode: 'pixels', width: null, height: null, keepAspect: true }).ok, false);
});

check('drawPlan: fills bars, scales source coordinates for previews', () => {
  const calls: unknown[] = [];
  const ctx: DrawContext = {
    fillStyle: '',
    fillRect: (...a) => calls.push(['fillRect', ...a]),
    drawImage: (_img, ...a) => calls.push(['drawImage', ...a]),
  };
  const src = { width: 1000, height: 1000 };
  const plan = planResize(src, {
    mode: 'social',
    sizeId: 'x-header',
    fit: 'fit',
    background: '#000000',
  });
  if (!plan.ok) throw new Error('plan failed');
  drawPlan(ctx, {} as CanvasImageSource, src, plan.placement, 0.5, '#000000', 0.25);
  eq(calls, [
    ['fillRect', 0, 0, 750, 250],
    ['drawImage', 0, 0, 250, 250, 250, 0, 250, 250],
  ]);
  eq(ctx.fillStyle, '#000000');
});

// --- audio-volume ---

const HEADER = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from '/in/0.mp4':
  Duration: 00:00:05.00, start: 0.000000, bitrate: 228 kb/s
  Stream #0:0[0x1](und): Video: h264 (High), yuv420p(progressive), 320x240, 25 fps (default)
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 44100 Hz, mono, fltp, 67 kb/s
At least one output file must be specified`;
const NO_AUDIO = `Input #0, mov,mp4, from '/in/0.mp4':
  Duration: 00:00:05.00, start: 0.000000, bitrate: 228 kb/s
  Stream #0:0[0x1](und): Video: h264 (High), yuv420p(progressive), 320x240, 25 fps (default)`;
const MEASURED = `[Parsed_loudnorm_0 @ 0x1]
{
\t"input_i" : "-46.86",
\t"input_tp" : "-42.26",
\t"input_lra" : "0.00",
\t"input_thresh" : "-56.86",
\t"output_i" : "-16.02",
\t"output_tp" : "-11.40",
\t"output_lra" : "0.00",
\t"output_thresh" : "-26.02",
\t"normalization_type" : "dynamic",
\t"target_offset" : "0.02"
}`;

const video = new File([new Uint8Array(8)], 'Holiday clip.MP4', { type: 'video/mp4' });
const song = new File([new Uint8Array(8)], 'song.mp3', { type: 'audio/mpeg' });
const argsOf = (built: string[] | { args: string[] }) =>
  Array.isArray(built) ? built : built.args;

check('volume: normalize measures first, then applies the measurement', () => {
  const plan = planVolume(
    video,
    'video',
    { mode: 'normalize', gainDb: 0, target: 'voice', fadeInSec: 0, fadeOutSec: 2 },
    5000,
  );
  eq(
    [plan.name, plan.mime, plan.run.output],
    ['Holiday clip-normalized.mp4', 'video/mp4', '/out/result.mp4'],
  );
  eq(plan.run.probe, true);
  const measure = plan.run.measure?.(HEADER);
  eq(measure?.slice(-3), ['-f', 'null', '-']);
  eq(plan.run.measure?.(NO_AUDIO), null);
  const args = argsOf(plan.run.args(HEADER, MEASURED)).join(' ');
  eq(args.includes('-map 0:v:0? -map 0:a:0 -c:v copy'), true);
  eq(args.includes('measured_I=-46.86'), true);
  eq(args.includes('aresample=44100,aformat=channel_layouts=mono'), true);
  eq(args.includes('afade=t=out:st=3:d=2'), true);
  eq(plan.info.measured?.inputI, -46.86);
  eq(plan.info.fadeOutSkipped, false);
});

check('volume: single-pass fallback, gain mode and no audio', () => {
  const norm = planVolume(song, 'audio', {
    mode: 'normalize',
    gainDb: 0,
    target: 'music',
    fadeInSec: 0,
    fadeOutSec: 0,
  });
  const single = argsOf(norm.run.args(HEADER, 'garbage')).join(' ');
  eq(single.includes('loudnorm=I=-14:TP=-1:LRA=11,'), true);
  eq(norm.info.measured, null);

  const gain = planVolume(song, 'audio', {
    mode: 'gain',
    gainDb: 8,
    target: 'voice',
    fadeInSec: 0,
    fadeOutSec: 0,
  });
  eq(gain.run.measure?.(HEADER), null);
  eq(gain.name, 'song-louder.mp3');
  const g = argsOf(gain.run.args(HEADER)).join(' ');
  eq(g.includes('volume=8dB,alimiter=limit=0.891:level=false'), true);
  eq(g.includes('-c:a libmp3lame'), true);
  let threw = '';
  try {
    gain.run.args(NO_AUDIO);
  } catch (e) {
    threw = e instanceof Error ? e.message : '';
  }
  eq(threw, 'This file has no sound track to change.');
});

console.log(`image/audio tools: ${passed} checks passed`);

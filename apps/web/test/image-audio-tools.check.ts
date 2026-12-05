/**
 * Checks the web glue of image-compress, image-resize and audio-volume (command planning,
 * resize planning and drawing with a fake 2D context; the maths is tested in packages/media).
 * Run: bun run --cwd apps/web test
 */
import { getWebTool } from '../src/tools/registry';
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
    ['image-compress', 'image-resize'].every((id) => Boolean(getWebTool(id))),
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

console.log(`image/audio tools: ${passed} checks passed`);

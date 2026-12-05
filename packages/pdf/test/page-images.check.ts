/**
 * Self-checks for PDF → images: options, file names, page order and render size.
 * Run: bun run --cwd packages/pdf test
 */
import {
  FORMAT_OPTIONS,
  MAX_CANVAS_PIXELS,
  MAX_CANVAS_SIDE,
  PAGE_IMAGE_MIME,
  pageImageName,
  pageRenderSize,
  RES_OPTIONS,
  resolutionOption,
  sortedPages,
} from '../src/page-images';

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

check('options match the app: 1200/2400 px, JPEG/PNG', () => {
  eq(
    RES_OPTIONS.map((r) => [r.value, r.maxWidth, r.quality]),
    [
      ['standard', 1200, 85],
      ['high', 2400, 92],
    ],
  );
  eq(
    FORMAT_OPTIONS.map((f) => f.value),
    ['jpeg', 'png'],
  );
  eq([PAGE_IMAGE_MIME.jpeg, PAGE_IMAGE_MIME.png], ['image/jpeg', 'image/png']);
  eq(resolutionOption('high').maxWidth, 2400);
});

check('names: 1-based page, jpg/png extension, fallback base', () => {
  eq(pageImageName('report', 0, 'jpeg'), 'report-page-1.jpg');
  eq(pageImageName('report.final', 11, 'png'), 'report.final-page-12.png');
  eq(pageImageName('', 2, 'jpeg'), 'document-page-3.jpg');
});

check('pages: sorted, unique, in range', () => {
  eq(sortedPages([4, 0, 2, 2, -1, 9, 1.5], 5), [0, 2, 4]);
  eq(sortedPages(new Set<number>(), 3), []);
});

check('render size: fits the width (A4 and US Letter)', () => {
  eq(pageRenderSize(612, 792, 1200), { width: 1200, height: 1553, scale: 1200 / 612 });
  const a4 = pageRenderSize(595.28, 841.89, 2400);
  eq([a4.width, a4.height], [2400, 3394]);
});

check('render size: very tall pages are capped to a drawable canvas', () => {
  const receipt = pageRenderSize(200, 20000, 2400);
  if (receipt.height > MAX_CANVAS_SIDE) throw new Error(`height ${receipt.height}`);
  if (receipt.width * receipt.height > MAX_CANVAS_PIXELS * 1.001) throw new Error('area');
  const poster = pageRenderSize(1000, 3000, 2400);
  if (poster.width * poster.height > MAX_CANVAS_PIXELS * 1.001) throw new Error('poster area');
  eq(poster.width < 2400, true);
});

check('render size: rejects empty pages', () => {
  let threw = false;
  try {
    pageRenderSize(0, 100, 1200);
  } catch {
    threw = true;
  }
  eq(threw, true);
});

console.log(`\n${passed} checks passed`);

/**
 * Self-checks for the shared placement maths and Edit PDF (annotations, undo, real redaction).
 * The redaction checks prove a redacted page has no extractable text and that the original
 * content is gone from the whole file, not just covered. Run: bun run --cwd packages/pdf test
 */
import {
  degrees,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFStream,
  PDFString,
  savePdfBytes,
  StandardFonts,
} from '../src';
import {
  addAnnotation,
  applyEdits,
  canUndo,
  createAnnotation,
  emptyHistory,
  isDrag,
  placementRect,
  redactedPages,
  redactPages,
  removeAnnotation,
  renderWidthAt,
  textBoxSize,
  undo,
  updateAnnotation,
  type Annotation,
} from '../src/edit';
import { encodePng } from '../src/images/png';
import {
  fitAspect,
  hitTest,
  makeFrame,
  moveRect,
  nudged,
  pointOnPage,
  rectAround,
  rectFromDrag,
  visualRectToPage,
  visualToPage,
} from '../src/placement';
import { decodePdfStreamBytes, extractPageTextLayer } from '../src/text';

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n     ${e instanceof Error ? e.stack : String(e)}`);
    process.exit(1);
  }
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}
function eq<T>(actual: T, expected: T, what = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  assert(a === e, `${what}: got ${a}, expected ${e}`);
}
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

// ---- Placement ------------------------------------------------------------------------------

await check('frames: size as displayed and visual → page mapping for every rotation', () => {
  const box = { x: 10, y: 20, width: 600, height: 800 };
  const f0 = makeFrame(box, 0);
  eq([f0.width, f0.height], [600, 800]);
  eq(visualToPage(f0, 0, 0), { x: 10, y: 820 }, 'top-left at 0°');
  const f90 = makeFrame(box, 90);
  eq([f90.rotation, f90.width, f90.height], [90, 800, 600]);
  eq(visualToPage(f90, 0, 0), { x: 10, y: 20 }, 'top-left at 90°');
  eq(makeFrame(box, -90).rotation, 270);
  eq(makeFrame(box, 450).rotation, 90);
  const r = visualRectToPage(makeFrame(box, 180), { x: 0, y: 0, width: 100, height: 50 });
  eq(r, { x: 510, y: 20, width: 100, height: 50 }, 'rect at 180°');
});

await check('pointer and rect maths in page fractions', () => {
  eq(pointOnPage(150, 50, { left: 100, top: 0, width: 200, height: 100 }), { x: 0.25, y: 0.5 });
  eq(pointOnPage(-5, 500, { left: 0, top: 0, width: 200, height: 100 }), { x: 0, y: 1 });
  eq(pointOnPage(1, 1, { left: 0, top: 0, width: 0, height: 0 }), { x: 0.5, y: 0.5 });
  eq(nudged({ x: 0.99, y: 0.01 }, 1, -1, 0.02), { x: 1, y: 0 });
  const d = rectFromDrag({ x: 0.6, y: 0.5 }, { x: 0.2, y: 1.4 });
  assert(near(d.x, 0.2) && near(d.y, 0.5) && near(d.width, 0.4) && near(d.height, 0.5), 'drag');
  eq(rectAround({ x: 0.95, y: 0.5 }, 0.2, 0.1), { x: 0.8, y: 0.45, width: 0.2, height: 0.1 });
  eq(moveRect({ x: 0.7, y: 0.1, width: 0.2, height: 0.2 }, 0.5, -0.5), {
    x: 0.8,
    y: 0,
    width: 0.2,
    height: 0.2,
  });
  const rects = [
    { x: 0, y: 0, width: 0.5, height: 0.5 },
    { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
  ];
  eq(hitTest(rects, { x: 0.3, y: 0.3 }), 1, 'topmost wins');
  eq(hitTest(rects, { x: 0.1, y: 0.1 }), 0);
  eq(hitTest(rects, { x: 0.9, y: 0.9 }), -1);
  eq(hitTest(rects, { x: 0.76, y: 0.5 }, 0.02), 1, 'finger margin');
  // A square image in a wide box on an A4-ish page (height/width = 1.5).
  const fit = fitAspect({ x: 0, y: 0, width: 0.6, height: 0.2 }, 1, 1.5);
  assert(near(fit.width, 0.3) && near(fit.height, 0.2) && near(fit.x, 0.15), 'fit aspect');
});

await check('text box size, render width, redacted pages', () => {
  const s = textBoxSize('Hello\nWorld!', 10, { width: 100, height: 200 });
  assert(near(s.width, 0.33) && near(s.height, 0.12), JSON.stringify(s));
  eq(renderWidthAt(595.28), 1654);
  const a = (page: number, kind: Annotation['kind']) =>
    ({
      id: `${page}${kind}`,
      page,
      kind,
      rect: { x: 0, y: 0, width: 0.1, height: 0.1 },
    }) as Annotation;
  eq(redactedPages([a(3, 'redact'), a(1, 'highlight'), a(0, 'redact'), a(3, 'redact')]), [0, 3]);
});

await check('undo history: add, move, remove, undo back to empty', () => {
  const box: Annotation = {
    id: 'x',
    page: 0,
    kind: 'whiteout',
    rect: { x: 0, y: 0, width: 0.1, height: 0.1 },
  };
  let h = emptyHistory();
  assert(!canUndo(h), 'nothing to undo');
  h = addAnnotation(h, box);
  h = updateAnnotation(h, 'x', { rect: { x: 0.5, y: 0.5, width: 0.1, height: 0.1 } });
  h = removeAnnotation(h, 'x');
  eq(h.present.length, 0);
  h = undo(h);
  eq(h.present[0].rect.x, 0.5, 'restored after remove');
  h = undo(h);
  eq(h.present[0].rect.x, 0, 'moved back');
  h = undo(h);
  eq([h.present.length, canUndo(h)], [0, false]);
  eq(undo(h), h, 'undo on empty is a no-op');
});

await check('placing: taps give default boxes, drags follow the pointer, text and images', () => {
  const page = { width: 600, height: 900 };
  const tap = { x: 0.5, y: 0.5 };
  eq(isDrag(tap, { x: 0.505, y: 0.5 }), false);
  eq(isDrag(tap, { x: 0.52, y: 0.5 }), true);
  const box = placementRect({ tool: 'redact', start: tap, end: tap, page })!;
  assert(near(box.width, 0.3) && near(box.height, 0.04) && near(box.x, 0.35), 'default box');
  const drag = placementRect({
    tool: 'highlight',
    start: { x: 0.2, y: 0.2 },
    end: { x: 0.1, y: 0.3 },
    page,
  })!;
  assert(near(drag.x, 0.1) && near(drag.width, 0.1) && near(drag.height, 0.1), 'drag box');
  // A drag that is wide but flat still counts as a tap for the box size.
  const flat = placementRect({ tool: 'whiteout', start: tap, end: { x: 0.8, y: 0.5 }, page })!;
  assert(near(flat.height, 0.04), 'flat drag');
  eq(
    placementRect({ tool: 'text', start: tap, end: tap, page, text: { text: '  ', size: 12 } }),
    null,
  );
  const text = placementRect({
    tool: 'text',
    start: { x: 0.99, y: 0.2 },
    end: tap,
    page,
    text: { text: 'Hi', size: 12 },
  })!;
  assert(near(text.x + text.width, 1) && near(text.y, 0.2), 'text kept on the page');
  eq(placementRect({ tool: 'image', start: tap, end: tap, page }), null);
  // Square image, tapped: 30% of the width, as tall as it is wide on the page.
  const img = placementRect({ tool: 'image', start: tap, end: tap, page, imageAspect: 1 })!;
  assert(near(img.width, 0.3) && near(img.height * 1.5, 0.3), 'tapped image');
  const tall = placementRect({ tool: 'image', start: tap, end: tap, page, imageAspect: 10 })!;
  assert(near(tall.height, 0.5), 'very tall images are capped');
  const a = createAnnotation('text', 2, text, { text: 'Hi', size: 16, color: 'red' });
  eq([a.kind, a.page, a.kind === 'text' && a.color], ['text', 2, 'red']);
  assert(createAnnotation('redact', 0, box).id !== a.id, 'ids are unique');
});

// ---- Drawing --------------------------------------------------------------------------------

async function twoPages(): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p0 = doc.addPage([600, 800]);
  p0.drawText('TOPSECRET account 12345', { x: 50, y: 700, size: 14, font });
  p0.drawText('Also on page one', { x: 50, y: 600, size: 14, font });
  const p1 = doc.addPage([600, 800]);
  p1.drawText('Public page two', { x: 50, y: 700, size: 14, font });
  return doc;
}

const PNG = encodePng(2, 2, 4, new Uint8Array(16).fill(200));

await check('applyEdits draws text (also on rotated pages), boxes and images', async () => {
  const doc = await twoPages();
  doc.getPage(1).setRotation(degrees(90));
  const rect = { x: 0.1, y: 0.1, width: 0.3, height: 0.05 };
  const result = await applyEdits(
    doc,
    [
      {
        id: '1',
        page: 0,
        kind: 'text',
        text: 'Added note\nsecond line',
        size: 12,
        color: 'red',
        rect,
      },
      { id: '2', page: 1, kind: 'text', text: 'Sideways ok ☕', size: 12, color: 'blue', rect },
      { id: '3', page: 0, kind: 'highlight', rect },
      { id: '4', page: 0, kind: 'whiteout', rect },
      { id: '5', page: 1, kind: 'image', imageId: 'img', aspect: 1, rect },
      { id: '6', page: 1, kind: 'image', imageId: 'img', aspect: 1, rect },
    ],
    { img: PNG },
  );
  eq(result.replaced, 1, 'unsupported glyphs');
  const saved = await PDFDocument.load(await savePdfBytes(doc));
  const t0 = extractPageTextLayer(saved.getPage(0));
  const t1 = extractPageTextLayer(saved.getPage(1));
  assert(t0.includes('Added note') && t0.includes('second line'), t0);
  assert(t1.includes('Sideways ok ?'), t1);
  // RGBA PNG = one image plus its alpha mask, embedded once for both placements.
  const images = [...saved.context.enumerateIndirectObjects()].filter(
    ([, o]) =>
      o instanceof PDFStream && o.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image'),
  );
  eq(images.length, 2, 'the image is embedded once');
});

await check('applyEdits rejects pages that are not there and missing images', async () => {
  const doc = await twoPages();
  const rect = { x: 0, y: 0, width: 0.1, height: 0.1 };
  let message = '';
  try {
    await applyEdits(doc, [{ id: '1', page: 5, kind: 'redact', rect }]);
  } catch (e) {
    message = (e as Error).message;
  }
  eq(message, 'Page 6 is not in this PDF.');
  try {
    await applyEdits(doc, [{ id: '1', page: 0, kind: 'image', imageId: 'nope', aspect: 1, rect }]);
    message = '';
  } catch (e) {
    message = (e as Error).message;
  }
  eq(message, 'An image is missing. Add it again.');
});

// ---- Redaction ------------------------------------------------------------------------------

/** A fake but structurally valid JPEG (pdf-lib only parses the SOF header). */
function fakeJpeg(width: number, height: number): Uint8Array {
  const sof = [0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3];
  for (let c = 1; c <= 3; c++) sof.push(c, 0x11, 0);
  return new Uint8Array([0xff, 0xd8, ...sof, ...new Array(64).fill(0), 0xff, 0xd9]);
}

/** Every string, name and decoded stream in the file, as one Latin-1 haystack. */
function everything(doc: PDFDocument): string {
  const parts: string[] = [];
  const latin1 = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join('');
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFStream) {
      parts.push(latin1(decodePdfStreamBytes(obj)), obj.dict.toString());
    } else {
      parts.push(obj.toString());
      if (obj instanceof PDFString || obj instanceof PDFHexString) parts.push(obj.decodeText());
    }
  }
  return parts.join('\n');
}

/** Internal links both ways and a form field with widgets on both pages: all pull on page 1. */
function addCrossLinks(doc: PDFDocument) {
  const [p0, p1] = doc.getPages();
  const link = (from: typeof p0, to: typeof p0) => {
    const annot = doc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [0, 0, 50, 50],
      Dest: [to.ref, 'XYZ', null, null, null],
      P: from.ref,
    });
    from.node.addAnnot(doc.context.register(annot));
  };
  link(p0, p1);
  link(p1, p0);
  const action = doc.context.obj({ S: 'GoTo', D: [p0.ref, 'Fit'] });
  const goTo = doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], A: action });
  p1.node.addAnnot(doc.context.register(goTo));
  const uri = doc.context.obj({ S: 'URI', URI: PDFString.of('https://example.com') });
  const web = doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], A: uri });
  p1.node.addAnnot(doc.context.register(web));
  const shared = doc.getForm().createTextField('shared');
  shared.setText('sharedvalue');
  shared.addToPage(p0, { x: 50, y: 500, width: 200, height: 20 });
  shared.addToPage(p1, { x: 50, y: 500, width: 200, height: 20 });
  const secret = doc.getForm().createTextField('secret');
  secret.setText('FIELDSECRET');
  secret.addToPage(p0, { x: 50, y: 400, width: 200, height: 20 });
}

await check('redaction: the redacted page has no text and the old content is gone', async () => {
  const src = await twoPages();
  addCrossLinks(src);
  await applyEdits(src, [
    { id: 'r', page: 0, kind: 'redact', rect: { x: 0.05, y: 0.1, width: 0.6, height: 0.05 } },
  ]);
  // Form fields are flattened and the redacted page loses its annotations, so nothing a
  // viewer draws above the content can show through the box when it is rendered.
  eq(src.getPage(0).node.lookup(PDFName.of('Annots')), undefined, 'no annotations on page 1');
  assert(src.getPage(1).node.lookupMaybe(PDFName.of('Annots'), PDFArray), 'page 2 keeps its links');
  // The black box alone is not enough: the text is still there before rasterizing.
  const covered = await PDFDocument.load(await savePdfBytes(src));
  assert(extractPageTextLayer(covered.getPage(0)).includes('TOPSECRET'), 'box alone leaves text');

  const out = await redactPages(covered, new Map([[0, fakeJpeg(1654, 2205)]]));
  const reloaded = await PDFDocument.load(await savePdfBytes(out));
  eq(reloaded.getPageCount(), 2, 'page count');
  eq(extractPageTextLayer(reloaded.getPage(0)), '', 'redacted page text');
  assert(extractPageTextLayer(reloaded.getPage(1)).includes('Public page two'), 'page 2 kept');
  const { width, height } = reloaded.getPage(0).getSize();
  eq([width, height], [600, 800], 'same page size');

  const all = everything(reloaded);
  for (const leaked of ['TOPSECRET', 'Also on page one', 'FIELDSECRET']) {
    assert(!all.includes(leaked), `"${leaked}" is still in the file`);
  }
  // Exact comparison (not a substring search) on the link annotations' URI actions.
  const linkAnnots = reloaded.getPage(1).node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  const linkUris = (linkAnnots?.asArray() ?? []).flatMap((ref) => {
    const action = reloaded.context
      .lookupMaybe(ref, PDFDict)
      ?.lookupMaybe(PDFName.of('A'), PDFDict);
    const uri = action?.lookup(PDFName.of('URI'));
    return uri instanceof PDFString || uri instanceof PDFHexString ? [uri.decodeText()] : [];
  });
  assert(
    linkUris.some((u) => u === 'https://example.com'),
    'web links survive',
  );
  const pageObjects = [...reloaded.context.enumerateIndirectObjects()].filter(
    ([, o]) => o instanceof PDFDict && o.lookup(PDFName.of('Type')) === PDFName.of('Page'),
  );
  eq(pageObjects.length, 2, 'only the two output pages exist');
  const annots = reloaded.getPage(1).node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  assert(annots && annots.size() > 0, 'page 2 keeps its annotations');
});

await check('redaction: rotated pages become upright images of the displayed size', async () => {
  const src = await twoPages();
  src.getPage(0).setRotation(degrees(90));
  const out = await redactPages(src, new Map([[0, fakeJpeg(100, 75)]]));
  const page = out.getPage(0);
  eq([page.getWidth(), page.getHeight(), page.getRotation().angle], [800, 600, 0]);
});

await check('redaction: bad page indexes are rejected', async () => {
  const src = await twoPages();
  let message = '';
  try {
    await redactPages(src, new Map([[2, fakeJpeg(10, 10)]]));
  } catch (e) {
    message = (e as Error).message;
  }
  eq(message, 'Page 3 is not in this PDF.');
});

console.log(`\n${passed} edit checks passed`);

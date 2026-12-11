/**
 * Self-checks for PDF compression, lossless structure optimization, and rasterized page building.
 * Run: bun run --cwd packages/pdf test
 */
import { zlibSync } from 'fflate';

import {
  appendRasterizedPage,
  compressPdfImages,
  decodePDFRawStream,
  degrees,
  displayedPageSize,
  loadPdfBytes,
  optimizePdfStructure,
  PDFArray,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  savePdfBytes,
  type ReencodeJpeg,
} from '../src';
import { downsamplePlane, isOpaquePlane } from '../src/images/pixels';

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

/** Fake encoder returning deterministic valid-header-like bytes smaller than big inputs. */
const fakeReencode =
  (outSize = 150, outScale = 0.5): ReencodeJpeg =>
  async (_bytes, { width, height, maxEdge }) => {
    const scale = Math.max(width, height) > maxEdge ? maxEdge / Math.max(width, height) : outScale;
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const out = new Uint8Array(outSize);
    out[0] = 0xff;
    out[1] = 0xd8;
    out[out.length - 2] = 0xff;
    out[out.length - 1] = 0xd9;
    return { bytes: out, width: w, height: h };
  };

await check('compresses Flate-wrapped and identity-Decode JPEG images', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 400]);

  const rawJpeg = new Uint8Array(4000);
  for (let i = 0; i < rawJpeg.length; i++) rawJpeg[i] = (i * 73 + (i >> 3)) & 0xff;
  rawJpeg[0] = 0xff;
  rawJpeg[1] = 0xd8;
  const wrapped = zlibSync(rawJpeg);
  const stream = PDFRawStream.of(
    doc.context.obj({
      Type: 'XObject',
      Subtype: 'Image',
      Width: 2000,
      Height: 1000,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      Filter: ['FlateDecode', 'DCTDecode'],
      Decode: [0, 1, 0, 1, 0, 1],
    }),
    wrapped,
  );
  const ref = doc.context.register(stream);
  page.node.set(PDFName.of('Resources'), doc.context.obj({ XObject: { Im1: ref } }));
  page.node.set(
    PDFName.of('Contents'),
    doc.context.register(
      PDFRawStream.of(doc.context.obj({}), new TextEncoder().encode('q /Im1 Do Q')),
    ),
  );

  const formats: (string | undefined)[] = [];
  const stats = await compressPdfImages(
    doc,
    { maxEdge: 1000, quality: 0.5 },
    async (bytes, opts) => {
      formats.push(opts.format);
      assert(bytes[0] === 0xff && bytes[1] === 0xd8, 'unwrapped Flate prefilter');
      return fakeReencode(120)(bytes, opts);
    },
    () => {},
  );

  assert(stats.images === 1 && stats.recompressed === 1, 'counted and recompressed');
  assert(formats[0] === 'jpeg', 'passed jpeg format');
  assert(stream.dict.lookup(PDFName.of('Filter')) === PDFName.of('DCTDecode'), 'plain DCT filter');
  assert(!stream.dict.has(PDFName.of('Decode')), 'identity Decode cleaned');
  assert(stream.dict.lookup(PDFName.of('Width'), PDFNumber).asNumber() === 1000, 'resized width');
});

await check(
  'compresses large Flate RGB, Indexed, and CMYK raster images via PNG handoff',
  async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);

    // Large 300x300 RGB uncompressed/Flate raster image (> SMALL_LOSSLESS_PIXELS).
    const w = 300;
    const h = 300;
    const rgb = new Uint8Array(w * h * 3);
    for (let i = 0; i < rgb.length; i++) rgb[i] = (i * 17) & 0xff;
    const flateRgb = zlibSync(rgb);
    const sRgb = PDFRawStream.of(
      doc.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: w,
        Height: h,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
        Filter: 'FlateDecode',
      }),
      flateRgb,
    );
    const r1 = doc.context.register(sRgb);

    // CMYK raw image.
    const cmyk = new Uint8Array(w * h * 4).fill(32);
    const sCmyk = PDFRawStream.of(
      doc.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: w,
        Height: h,
        ColorSpace: 'DeviceCMYK',
        BitsPerComponent: 8,
      }),
      cmyk,
    );
    const r2 = doc.context.register(sCmyk);

    // Tiny 32x32 icon should NOT be converted to lossy JPEG.
    const tiny = zlibSync(new Uint8Array(32 * 32 * 3).fill(10));
    const sTiny = PDFRawStream.of(
      doc.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: 32,
        Height: 32,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
        Filter: 'FlateDecode',
      }),
      tiny,
    );
    const r3 = doc.context.register(sTiny);

    page.node.set(
      PDFName.of('Resources'),
      doc.context.obj({ XObject: { Im1: r1, Im2: r2, Im3: r3 } }),
    );
    page.node.set(
      PDFName.of('Contents'),
      doc.context.register(
        PDFRawStream.of(doc.context.obj({}), new TextEncoder().encode('/Im1 Do /Im2 Do /Im3 Do')),
      ),
    );

    const seenPngHeaders: number[] = [];
    const stats = await compressPdfImages(
      doc,
      { maxEdge: 200, quality: 0.6 },
      async (bytes, opts) => {
        assert(opts.format === 'png', 'raster images sent as png');
        if (bytes[0] === 0x89 && bytes[1] === 0x50) seenPngHeaders.push(opts.width);
        return fakeReencode(200)(bytes, opts);
      },
      () => {},
    );

    assert(stats.images === 3, `expected 3 images, got ${stats.images}`);
    assert(
      stats.recompressed === 2,
      `expected 2 large rasters recompressed, got ${stats.recompressed}`,
    );
    assert(seenPngHeaders.length === 2, 'encoded valid PNG handoffs');
    assert(
      sRgb.dict.lookup(PDFName.of('Filter')) === PDFName.of('DCTDecode'),
      'RGB raster became JPEG',
    );
    assert(
      sCmyk.dict.lookup(PDFName.of('ColorSpace')) === PDFName.of('DeviceRGB'),
      'CMYK raster became RGB JPEG',
    );
    assert(
      sTiny.dict.lookup(PDFName.of('Filter')) === PDFName.of('FlateDecode'),
      'tiny icon kept Flate',
    );
  },
);

await check('drops opaque SMask and resizes non-opaque SMask safely even when shared', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 400]);

  const opaqueAlpha = new Uint8Array(400 * 400).fill(255);
  assert(isOpaquePlane(opaqueAlpha), 'opaque detection');
  const opaqueMaskRef = doc.context.register(
    PDFRawStream.of(
      doc.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: 400,
        Height: 400,
        ColorSpace: 'DeviceGray',
        BitsPerComponent: 8,
        Filter: 'FlateDecode',
      }),
      zlibSync(opaqueAlpha),
    ),
  );

  const semiAlpha = new Uint8Array(400 * 400);
  semiAlpha.fill(128);
  semiAlpha[0] = 0;
  const semiMaskRef = doc.context.register(
    PDFRawStream.of(
      doc.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: 400,
        Height: 400,
        ColorSpace: 'DeviceGray',
        BitsPerComponent: 8,
        Filter: 'FlateDecode',
      }),
      zlibSync(semiAlpha),
    ),
  );

  const im1 = doc.context.register(
    PDFRawStream.of(
      doc.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: 400,
        Height: 400,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
        Filter: 'DCTDecode',
        SMask: opaqueMaskRef,
      }),
      new Uint8Array(5000).fill(9),
    ),
  );

  // Two images sharing semiMaskRef; one gets resized to 200x200, other fails reencode.
  const im2 = doc.context.register(
    PDFRawStream.of(
      doc.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: 400,
        Height: 400,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
        Filter: 'DCTDecode',
        SMask: semiMaskRef,
      }),
      new Uint8Array(5000).fill(7),
    ),
  );
  const im3 = doc.context.register(
    PDFRawStream.of(
      doc.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: 400,
        Height: 400,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
        Filter: 'DCTDecode',
        SMask: semiMaskRef,
      }),
      new Uint8Array(4000).fill(5),
    ),
  );

  page.node.set(
    PDFName.of('Resources'),
    doc.context.obj({ XObject: { Im1: im1, Im2: im2, Im3: im3 } }),
  );
  page.node.set(
    PDFName.of('Contents'),
    doc.context.register(
      PDFRawStream.of(doc.context.obj({}), new TextEncoder().encode('/Im1 Do /Im2 Do /Im3 Do')),
    ),
  );

  let call = 0;
  const stats = await compressPdfImages(
    doc,
    { maxEdge: 200, quality: 0.5 },
    async (bytes, opts) => {
      call++;
      if (call === 3) throw new Error('skip third');
      return fakeReencode(200)(bytes, opts);
    },
    () => {},
  );

  // SMasks must NOT be counted as standalone color images!
  assert(stats.images === 3, `only 3 main images counted, got ${stats.images}`);
  const d1 = doc.context.lookup(im1, PDFStream).dict;
  assert(!d1.has(PDFName.of('SMask')), 'opaque SMask dropped');
  assert(!doc.context.lookup(opaqueMaskRef), 'dropped opaque SMask pruned as orphan');

  const d2 = doc.context.lookup(im2, PDFStream).dict;
  const d3 = doc.context.lookup(im3, PDFStream).dict;
  const newSmask2 = d2.lookup(PDFName.of('SMask'), PDFStream) as PDFRawStream;
  const oldSmask3 = d3.lookup(PDFName.of('SMask'), PDFStream) as PDFRawStream;
  assert(newSmask2 !== oldSmask3, 'shared SMask cloned for resized image');
  assert(newSmask2.dict.lookup(PDFName.of('Width'), PDFNumber).asNumber() === 200, 'resized SMask');
  assert(
    oldSmask3.dict.lookup(PDFName.of('Width'), PDFNumber).asNumber() === 400,
    'original SMask intact',
  );
  assert(decodePDFRawStream(newSmask2).decode().length === 200 * 200, 'decodable resized mask');
});

await check('downsamplePlane scales mask cleanly', () => {
  const src = new Uint8Array([0, 255, 0, 255]);
  const out = downsamplePlane(src, 4, 1, 2, 1);
  assert(out.length === 2 && out[0] === 0 && out[1] === 255, '2px endpoints preserved');
});

await check(
  'optimizePdfStructure strips junk, prunes orphans, dedups streams, and Flates raw streams',
  async () => {
    const doc = await PDFDocument.create();
    const page1 = doc.addPage([400, 400]);
    const page2 = doc.addPage([400, 400]);

    // Add PieceInfo + Thumb pointing to big private blobs.
    const privateBlob = doc.context.register(
      PDFRawStream.of(doc.context.obj({}), new Uint8Array(8000).fill(65)),
    );
    doc.catalog.set(PDFName.of('PieceInfo'), privateBlob);
    page1.node.set(PDFName.of('Thumb'), privateBlob);

    // Add unreferenced orphan stream.
    doc.context.register(PDFRawStream.of(doc.context.obj({}), new Uint8Array(4000).fill(66)));

    // Add duplicate identical uncompressed streams referenced from both pages.
    const rawPayload = new TextEncoder().encode(
      'BT /F1 12 Tf 10 10 Td (Hello repeated stream) Tj ET\n'.repeat(30),
    );
    const dupA = doc.context.register(
      PDFRawStream.of(doc.context.obj({ Length1: rawPayload.length }), rawPayload.slice()),
    );
    const dupB = doc.context.register(
      PDFRawStream.of(doc.context.obj({ Length1: rawPayload.length }), rawPayload.slice()),
    );
    page1.node.set(PDFName.of('Contents'), dupA);
    page2.node.set(PDFName.of('Contents'), dupB);

    const before = (await savePdfBytes(doc)).length;
    const stats = optimizePdfStructure(doc);
    const saved = await savePdfBytes(doc);

    assert(stats.removedJunk >= 2, 'stripped PieceInfo and Thumb');
    assert(stats.removedOrphans >= 2, 'pruned private blob + explicit orphan');
    assert(stats.compressedStreams >= 1, 'flated raw streams');
    assert(stats.deduplicatedStreams === 1, 'deduplicated matching stream');
    assert(saved.length < before / 2, `expected big shrink: ${before} -> ${saved.length}`);

    // Verify Length1 stayed equal to uncompressed size & file reloads cleanly.
    const reloaded = await loadPdfBytes(saved);
    assert(reloaded.getPageCount() === 2, 'reloaded 2 pages');
    const p1c = reloaded.getPage(0).node.Contents();
    assert(p1c instanceof PDFRawStream || p1c instanceof PDFArray, 'valid contents');
  },
);

await check(
  'pruneUnusedPageResources removes unreferenced fallback fonts and drops their streams',
  async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);

    const usedFontStream = doc.context.register(
      PDFRawStream.of(doc.context.obj({ Length1: 200 }), new Uint8Array(200).fill(1)),
    );
    const unusedFontStream = doc.context.register(
      PDFRawStream.of(doc.context.obj({ Subtype: 'OpenType' }), new Uint8Array(20_000).fill(7)),
    );
    const usedFont = doc.context.register(
      doc.context.obj({
        Type: 'Font',
        Subtype: 'Type1',
        FontDescriptor: doc.context.obj({ FontFile2: usedFontStream }),
      }),
    );
    const unusedFont = doc.context.register(
      doc.context.obj({
        Type: 'Font',
        Subtype: 'Type0',
        FontDescriptor: doc.context.obj({ FontFile3: unusedFontStream }),
      }),
    );

    page.node.set(
      PDFName.of('Resources'),
      doc.context.obj({ Font: { F1: usedFont, cjk: unusedFont } }),
    );
    page.node.set(
      PDFName.of('Contents'),
      doc.context.register(
        PDFRawStream.of(doc.context.obj({}), new TextEncoder().encode('BT /F1 12 Tf (Hi) Tj ET')),
      ),
    );

    const stats = optimizePdfStructure(doc);
    assert(stats.removedUnusedResources >= 1, 'removed unused /cjk font resource');
    assert(!doc.context.lookup(unusedFontStream), 'pruned unused font stream');
    assert(!!doc.context.lookup(usedFontStream), 'kept used font stream');
  },
);

await check('displayedPageSize and appendRasterizedPage handle rotated pages', async () => {
  const doc = await PDFDocument.create();
  const p0 = doc.addPage([600, 800]);
  const p90 = doc.addPage([600, 800]);
  p90.setRotation(degrees(90));

  const s0 = displayedPageSize(p0);
  const s90 = displayedPageSize(p90);
  assert(s0.widthPt === 600 && s0.heightPt === 800, '0 deg size');
  assert(s90.widthPt === 800 && s90.heightPt === 600, '90 deg swapped size');

  // Minimal 1x1 JPEG for embedJpg check.
  const tinyJpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
    0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x03, 0x02, 0x02, 0x03, 0x02, 0x02, 0x03,
    0x03, 0x03, 0x03, 0x04, 0x03, 0x03, 0x04, 0x05, 0x08, 0x05, 0x05, 0x04, 0x04, 0x05, 0x0a, 0x07,
    0x07, 0x06, 0x08, 0x0c, 0x0a, 0x0c, 0x0c, 0x0b, 0x0a, 0x0b, 0x0b, 0x0d, 0x0e, 0x12, 0x10, 0x0d,
    0x0e, 0x11, 0x0e, 0x0b, 0x0b, 0x10, 0x16, 0x10, 0x11, 0x13, 0x14, 0x15, 0x15, 0x15, 0x0c, 0x0f,
    0x17, 0x18, 0x16, 0x14, 0x18, 0x12, 0x14, 0x15, 0x14, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x09, 0xff, 0xc4, 0x00, 0x14,
    0x10, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xd2, 0xcf, 0x20, 0xff,
    0xd9,
  ]);

  const out = await PDFDocument.create();
  await appendRasterizedPage(out, { ...s90, jpeg: tinyJpeg });
  const reloaded = await loadPdfBytes(await savePdfBytes(out));
  assert(
    reloaded.getPage(0).getWidth() === 800 && reloaded.getPage(0).getHeight() === 600,
    'kept rotated page dims',
  );
});

console.log(`\n${passed} compress checks passed`);

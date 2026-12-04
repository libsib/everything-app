/**
 * Self-checks for the pure image-extraction lib (the repo has no test runner).
 * Run: bun run --cwd packages/pdf test
 * Exits non-zero on the first failure.
 */
import { unzlibSync, zlibSync } from 'fflate';

import {
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFRef,
} from '../src/core/pdfLib';

import { classifyImage } from '../src/images/classify';
import {
  extractImage,
  extractImages,
  findPageImages,
  type ExtractedImage,
} from '../src/images/extract';
import {
  extractedImageName,
  FORMAT_INFO,
  isSmallImage,
  SMALL_IMAGE_PX,
} from '../src/images/naming';
import { expandPalette, unpackSamples, unpredict } from '../src/images/pixels';
import { crc32, encodePng } from '../src/images/png';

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

function sameBytes(a: Uint8Array, b: Uint8Array, what = 'bytes') {
  assert(a.length === b.length, `${what}: length ${a.length} != ${b.length}`);
  for (let i = 0; i < a.length; i++) assert(a[i] === b[i], `${what}: byte ${i} differs`);
}

/** Tiny PNG decoder for our own 8-bit, non-interlaced output (independent of the encoder). */
function decodePng(png: Uint8Array) {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  sameBytes(png.subarray(0, 8), new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), 'signature');
  let pos = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const idat: Uint8Array[] = [];
  while (pos < png.length) {
    const len = view.getUint32(pos);
    const type = String.fromCharCode(...png.subarray(pos + 4, pos + 8));
    const data = png.subarray(pos + 8, pos + 8 + len);
    assert(view.getUint32(pos + 8 + len) === crc32(png, pos + 4, pos + 8 + len), `${type} CRC`);
    if (type === 'IHDR') {
      width = view.getUint32(pos + 8);
      height = view.getUint32(pos + 12);
      assert(data[8] === 8, 'bit depth 8');
      channels = { 0: 1, 4: 2, 2: 3, 6: 4 }[data[9]] ?? 0;
    } else if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const joined = new Uint8Array(idat.reduce((n, d) => n + d.length, 0));
  let o = 0;
  for (const d of idat) {
    joined.set(d, o);
    o += d.length;
  }
  const pixels = unpredict(unzlibSync(joined), {
    predictor: 15,
    colors: channels,
    bitsPerComponent: 8,
    columns: width,
  });
  return { width, height, channels, pixels };
}

/** A fake but structurally valid JPEG (pdf-lib only parses the SOF header). */
function fakeJpeg(width: number, height: number, comps: 3 | 4): Uint8Array {
  const sof = [
    0xff,
    0xc0,
    0,
    8 + comps * 3,
    8,
    height >> 8,
    height & 255,
    width >> 8,
    width & 255,
    comps,
  ];
  for (let c = 1; c <= comps; c++) sof.push(c, 0x11, 0);
  const filler = Array.from({ length: 200 }, (_, i) => (i * 37) & 0x7f);
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0,
    16,
    74,
    70,
    73,
    70,
    0,
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
    ...sof,
    ...filler,
    0xff,
    0xd9,
  ]);
}

/** Deterministic RGBA test pattern with varying alpha. */
function rgbaPattern(w: number, h: number): Uint8Array {
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      px[i] = (x * 7) & 255;
      px[i + 1] = (y * 13) & 255;
      px[i + 2] = (x * y) & 255;
      px[i + 3] = (x + y * 3) & 255;
    }
  }
  return px;
}

/** PNG-predictor encodes rows with the given per-row filter types (for DecodeParms tests). */
function pngPredict(data: Uint8Array, rowBytes: number, bpp: number, types: number[]): Uint8Array {
  const rows = data.length / rowBytes;
  const out = new Uint8Array(rows * (rowBytes + 1));
  for (let y = 0; y < rows; y++) {
    const t = types[y % types.length];
    out[y * (rowBytes + 1)] = t;
    for (let i = 0; i < rowBytes; i++) {
      const x = data[y * rowBytes + i];
      const a = i >= bpp ? data[y * rowBytes + i - bpp] : 0;
      const b = y > 0 ? data[(y - 1) * rowBytes + i] : 0;
      const c = y > 0 && i >= bpp ? data[(y - 1) * rowBytes + i - bpp] : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][t];
      out[y * (rowBytes + 1) + 1 + i] = (x - pred) & 255;
    }
  }
  return out;
}

async function collect(doc: PDFDocument) {
  const images: ExtractedImage[] = [];
  const summary = await extractImages(doc, { onImage: (img) => void images.push(img) });
  return { images, summary };
}

async function main() {
  await check('crc32 known value', () => {
    assert(crc32(new TextEncoder().encode('123456789')) === 0xcbf43926, 'crc32("123456789")');
  });

  await check('PNG encoder round-trips gray, GA, RGB, RGBA', () => {
    for (const ch of [1, 2, 3, 4] as const) {
      const w = 17;
      const h = 9;
      const px = rgbaPattern(w, h * ch).subarray(0, w * h * ch);
      const out = decodePng(encodePng(w, h, ch, px));
      assert(out.width === w && out.height === h && out.channels === ch, `header ch=${ch}`);
      sameBytes(out.pixels, px, `pixels ch=${ch}`);
    }
  });

  await check('PNG predictor un-filter (all 5 row types, bpp 3)', () => {
    const w = 11;
    const rgb = rgbaPattern(w, 10).filter((_, i) => i % 4 !== 3);
    const predicted = pngPredict(rgb, w * 3, 3, [0, 1, 2, 3, 4]);
    const back = unpredict(predicted, {
      predictor: 15,
      colors: 3,
      bitsPerComponent: 8,
      columns: w,
    });
    sameBytes(back, rgb, 'unpredicted');
  });

  await check('TIFF predictor 2', () => {
    const rows = [10, 5, 250, 1, 20, 20, 20, 20];
    const back = unpredict(new Uint8Array(rows), {
      predictor: 2,
      colors: 1,
      bitsPerComponent: 8,
      columns: 4,
    });
    sameBytes(back, new Uint8Array([10, 15, 9, 10, 20, 40, 60, 80]));
  });

  await check('unpack 1/2/4-bit samples with row padding', () => {
    // width 3, 1-bit: row 0b101xxxxx, row 0b011xxxxx
    sameBytes(
      unpackSamples(new Uint8Array([0b10100000, 0b01100000]), 3, 2, 1, 1, false),
      new Uint8Array([1, 0, 1, 0, 1, 1]),
    );
    sameBytes(
      unpackSamples(new Uint8Array([0b11000110]), 4, 1, 1, 2, true),
      new Uint8Array([255, 0, 85, 170]),
    );
    sameBytes(
      unpackSamples(new Uint8Array([0xf0, 0x80]), 3, 1, 1, 4, false),
      new Uint8Array([15, 0, 8]),
    );
  });

  await check('palette expansion clamps out-of-range indexes', () => {
    const palette = new Uint8Array([255, 0, 0, 0, 0, 255]);
    sameBytes(
      expandPalette(new Uint8Array([0, 1, 7]), palette, 3, 1),
      new Uint8Array([255, 0, 0, 0, 0, 255, 0, 0, 255]),
    );
  });

  // --- Build a PDF with real image XObjects --------------------------------------------

  const jpeg = fakeJpeg(320, 200, 3);
  const cmykJpeg = fakeJpeg(100, 100, 4);
  const pngW = 90;
  const pngH = 70;
  const pngPixels = rgbaPattern(pngW, pngH);
  const pngFile = encodePng(pngW, pngH, 4, pngPixels);

  const doc = await PDFDocument.create();
  const jpg = await doc.embedJpg(jpeg);
  const cmyk = await doc.embedJpg(cmykJpeg);
  const png = await doc.embedPng(pngFile);
  const p1 = doc.addPage([400, 400]);
  const p2 = doc.addPage([400, 400]);
  p1.drawImage(jpg, { x: 0, y: 0, width: 100, height: 100 });
  p1.drawImage(png, { x: 100, y: 0, width: 90, height: 70 });
  p2.drawImage(jpg, { x: 0, y: 0, width: 100, height: 100 }); // reused: export once
  p2.drawImage(cmyk, { x: 200, y: 0, width: 50, height: 50 });

  // Indexed 1-bit palette image (8x2) and a predictor-encoded RGB image (12x6).
  const ctx = doc.context;
  const indexedBits = new Uint8Array([0b10101010, 0b01010101]);
  const indexedRef = ctx.register(
    ctx.flateStream(indexedBits, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 8,
      Height: 2,
      BitsPerComponent: 1,
      ColorSpace: ['Indexed', 'DeviceRGB', 1, PDFHexString.of('00FF000000FF')],
    }),
  );
  const predW = 12;
  const predH = 6;
  const predRgb = rgbaPattern(predW, predH).filter((_, i) => i % 4 !== 3);
  const predRef = ctx.register(
    PDFRawStream.of(
      ctx.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: predW,
        Height: predH,
        BitsPerComponent: 8,
        ColorSpace: 'DeviceRGB',
        Filter: 'FlateDecode',
        DecodeParms: { Predictor: 15, Colors: 3, Columns: predW, BitsPerComponent: 8 },
      }),
      zlibSync(pngPredict(predRgb, predW * 3, 3, [4, 2, 1, 0, 3, 4])),
    ),
  );
  const ccittRef = ctx.register(
    ctx.stream(new Uint8Array([0, 1, 2]), {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 100,
      Height: 100,
      BitsPerComponent: 1,
      ColorSpace: 'DeviceGray',
      Filter: 'CCITTFaxDecode',
    }),
  );
  const p3 = doc.addPage([400, 400]);
  p3.node.setXObject(PDFName.of('Ix'), indexedRef);
  p3.node.setXObject(PDFName.of('Pr'), predRef);
  p3.node.setXObject(PDFName.of('Cc'), ccittRef);

  // Page 4 draws page 1 as a Form XObject: its images must be found through the form.
  const p4 = doc.addPage([400, 400]);
  const [embedded] = await doc.embedPages([p1]);
  p4.drawPage(embedded);

  const bytes = await doc.save();
  const loaded = await PDFDocument.load(bytes);

  await check('finds images through pages and forms, de-duplicated', () => {
    const found = findPageImages(loaded);
    // jpeg, png, cmyk, indexed, predicted, ccitt (SMask is not a page image)
    assert(found.length === 6, `found ${found.length}`);
    const jpegEntry = found.find((f) => classifyImage(f.stream).kind === 'jpeg' && f.pages.has(1));
    assert(jpegEntry, 'jpeg found');
    assert([...jpegEntry.pages].join() === '1,2,4', `jpeg pages ${[...jpegEntry.pages]}`);
  });

  const { images, summary } = await collect(loaded);

  await check('summary counts exported and skipped', () => {
    assert(summary.found === 6, `found ${summary.found}`);
    assert(summary.exported === 5, `exported ${summary.exported}`);
    assert(summary.skipped === 1 && summary.skippedBy['unsupported-filter'] === 1, 'ccitt skipped');
  });

  await check('JPEG round-trips byte-identical', () => {
    const out = images.find((i) => i.format === 'jpeg' && !i.cmyk);
    assert(out, 'jpeg exported');
    assert(out.width === 320 && out.height === 200, 'jpeg size');
    sameBytes(out.bytes, jpeg, 'jpeg');
    assert(out.pages.join() === '1,2,4', `pages ${out.pages}`);
  });

  await check('CMYK JPEG is exported and flagged', () => {
    const out = images.find((i) => i.cmyk);
    assert(out && out.format === 'jpeg', 'cmyk exported');
    sameBytes(out.bytes, cmykJpeg, 'cmyk jpeg');
  });

  await check('PNG with SMask decodes to the same RGBA pixels', () => {
    const out = images.find((i) => i.format === 'png' && i.width === pngW);
    assert(out, 'png exported');
    const decoded = decodePng(out.bytes);
    assert(decoded.channels === 4, `channels ${decoded.channels}`);
    sameBytes(decoded.pixels, pngPixels, 'rgba');
  });

  await check('indexed 1-bit palette image expands to RGB', () => {
    const out = images.find((i) => i.format === 'png' && i.width === 8);
    assert(out, 'indexed exported');
    const d = decodePng(out.bytes);
    assert(d.channels === 3, 'rgb');
    const green = [0, 255, 0];
    const blue = [0, 0, 255];
    const row0 = [blue, green, blue, green, blue, green, blue, green].flat();
    const row1 = [green, blue, green, blue, green, blue, green, blue].flat();
    sameBytes(d.pixels, new Uint8Array([...row0, ...row1]), 'indexed pixels');
  });

  await check('Flate + PNG predictor image decodes to the original pixels', () => {
    const out = images.find((i) => i.format === 'png' && i.width === predW);
    assert(out, 'predicted exported');
    sameBytes(decodePng(out.bytes).pixels, predRgb, 'predicted pixels');
  });

  await check('classification skips masks, 16-bit, JBIG2 and flags JPX', () => {
    const mk = (dict: Record<string, unknown>) =>
      PDFRawStream.of(
        ctx.obj({
          Type: 'XObject',
          Subtype: 'Image',
          Width: 10,
          Height: 10,
          ...dict,
        } as never) as unknown as PDFDict,
        new Uint8Array(),
      );
    const kind = (s: PDFRawStream) => {
      const p = classifyImage(s);
      return p.kind === 'skip' ? p.reason : p.kind;
    };
    assert(kind(mk({ ImageMask: true, BitsPerComponent: 1 })) === 'mask', 'mask');
    assert(
      kind(mk({ BitsPerComponent: 16, ColorSpace: 'DeviceRGB' })) === 'unsupported-depth',
      '16-bit',
    );
    assert(
      kind(mk({ Filter: 'JBIG2Decode', BitsPerComponent: 1 })) === 'unsupported-filter',
      'jbig2',
    );
    assert(kind(mk({ Filter: 'JPXDecode' })) === 'jp2', 'jpx');
    assert(
      kind(mk({ BitsPerComponent: 8, ColorSpace: 'DeviceCMYK' })) === 'unsupported-color',
      'raw cmyk',
    );
    assert(
      kind(
        mk({ BitsPerComponent: 8, ColorSpace: ['Separation', 'Spot', 'DeviceCMYK', PDFRef.of(1)] }),
      ) === 'unsupported-color',
      'separation',
    );
    assert(
      kind(mk({ BitsPerComponent: 8, ColorSpace: 'DeviceGray', Decode: [1, 0] })) === 'png',
      'inverted',
    );
    assert(
      kind(mk({ BitsPerComponent: 8, ColorSpace: 'DeviceGray', Decode: [0, 0.5] })) ===
        'custom-decode',
      'decode',
    );
    assert(kind(mk({ Width: 0 })) === 'invalid', 'invalid');
  });

  await check('broken stream data is skipped, not thrown', () => {
    const broken = PDFRawStream.of(
      ctx.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: 4,
        Height: 4,
        BitsPerComponent: 8,
        ColorSpace: 'DeviceRGB',
        Filter: 'FlateDecode',
      }),
      new Uint8Array([1, 2, 3, 4, 5]),
    );
    const out = extractImage(broken);
    assert('skip' in out || out.format === 'png', 'no throw');
  });

  await check('encrypted PDF: images decrypt before export', async () => {
    const enc = await PDFDocument.create();
    const page = enc.addPage([200, 200]);
    page.drawImage(await enc.embedJpg(jpeg), { x: 0, y: 0, width: 50, height: 50 });
    page.drawImage(await enc.embedPng(pngFile), { x: 50, y: 0, width: 50, height: 50 });
    enc.encrypt({ userPassword: 'pw', ownerPassword: 'pw', algorithm: 'AES-256' });
    const reopened = await PDFDocument.load(await enc.save(), { password: 'pw' });
    const { images: out } = await collect(reopened);
    const j = out.find((i) => i.format === 'jpeg');
    const p = out.find((i) => i.format === 'png');
    assert(j && p, `exported ${out.length}`);
    sameBytes(j.bytes, jpeg, 'decrypted jpeg');
    sameBytes(decodePng(p.bytes).pixels, pngPixels, 'decrypted png');
  });

  await check('naming: file names, small images, format info', () => {
    assert(
      extractedImageName('report', { pages: [3, 5], format: 'jpeg' }, 2) === 'report-p3-2.jpg',
      'jpeg name',
    );
    assert(
      extractedImageName('a', { pages: [], format: 'jp2' }, 1) === 'a-p1-1.jp2',
      'no pages falls back to p1',
    );
    assert(FORMAT_INFO.png.mime === 'image/png', 'png mime');
    assert(isSmallImage({ width: SMALL_IMAGE_PX - 1, height: 500 }), 'thin is small');
    assert(!isSmallImage({ width: SMALL_IMAGE_PX, height: SMALL_IMAGE_PX }), 'edge not small');
  });

  console.log(`\n${passed} checks passed`);
}

void main();

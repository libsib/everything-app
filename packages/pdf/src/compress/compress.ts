/**
 * Compresses a PDF by:
 *  1. Stripping editor private junk (/PieceInfo, /Thumb) & unreachable orphan objects.
 *  2. Re-encoding embedded photos and large lossless raster images (JPEG / Flate / LZW /
 *     RunLength / Indexed / raw CMYK) down to `level.maxEdge` & `level.quality`, while
 *     resizing, Flate-compressing, or dropping opaque soft alpha masks (/SMask).
 *  3. Compressing uncompressed / legacy content & font streams and deduplicating identical
 *     streams losslessly.
 *
 * Intentionally skipped (never corrupted):
 *  - `/ImageMask true` 1-bit glyph/stencil masks
 *  - CMYK JPEGs (`/DCTDecode` + CMYK) and JPX/JBIG2/CCITT streams (handled by rasterize mode)
 *  - Small lossless Flate images (<= 8 KB and <= 256x256 px) so tiny UI icons stay crisp
 *  - Any image where recompression doesn't beat the original byte size
 */
import { zlibSync } from 'fflate';

import { imageFilters, isCmykImage, isImageStream } from '../core/images';
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  type PDFDocument,
} from '../core/pdfLib';
import {
  classifySoftMask,
  decodeKind,
  MAX_DECODE_PIXELS,
  predictorOf,
  resolveColorSpace,
} from '../images/classify';
import {
  cmykToRgb,
  downsamplePlane,
  expandPalette,
  invert,
  isOpaquePlane,
  unpackSamples,
  unpredict,
} from '../images/pixels';
import { encodePng } from '../images/png';
import {
  compressNonImageStreams,
  deduplicateStreams,
  pruneUnreachableObjects,
  pruneUnusedPageResources,
  stripEditorJunk,
} from './optimize';
import type { Level } from './presets';

const N = {
  Filter: PDFName.of('Filter'),
  DCTDecode: PDFName.of('DCTDecode'),
  FlateDecode: PDFName.of('FlateDecode'),
  Width: PDFName.of('Width'),
  Height: PDFName.of('Height'),
  ColorSpace: PDFName.of('ColorSpace'),
  BitsPerComponent: PDFName.of('BitsPerComponent'),
  DecodeParms: PDFName.of('DecodeParms'),
  Decode: PDFName.of('Decode'),
  ImageMask: PDFName.of('ImageMask'),
  SMask: PDFName.of('SMask'),
  DeviceGray: PDFName.of('DeviceGray'),
  DeviceRGB: PDFName.of('DeviceRGB'),
};

const DECODABLE = new Set<PDFName>(
  ['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode'].map(
    PDFName.of,
  ),
);

const SMALL_LOSSLESS_BYTES = 8 * 1024;
const SMALL_LOSSLESS_PIXELS = 256 * 256;

export type CompressStats = {
  /** Number of compressible candidate images inspected. */
  images: number;
  /** Number of images shrunk / updated. */
  recompressed: number;
  /** Count of structural optimizations applied (junk/orphans removed, streams compressed/deduped). */
  optimized: number;
};

/**
 * Decodes a JPEG or PNG, scales it so its long edge is at most `maxEdge`, and re-encodes it
 * as an RGB JPEG at `quality` (0..1). `width`/`height` are the image's size from the PDF.
 * Throw to leave that image as it was.
 */
export type ReencodeJpeg = (
  bytes: Uint8Array,
  options: {
    width: number;
    height: number;
    maxEdge: number;
    quality: number;
    format?: 'jpeg' | 'png';
  },
) => Promise<{ bytes: Uint8Array; width: number; height: number }>;

function num(dict: PDFDict, key: PDFName): number | undefined {
  const v = dict.lookup(key);
  return v instanceof PDFNumber ? v.asNumber() : undefined;
}

/** Counts how many indirect objects reference each `/SMask` stream ref. */
function countSmaskRefs(doc: PDFDocument): Map<string, number> {
  const counts = new Map<string, number>();
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || !isImageStream(obj)) continue;
    const raw = obj.dict.get(N.SMask);
    if (raw instanceof PDFRef) {
      const id = raw.toString();
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

function partiallyDecoded(stream: PDFRawStream, preFilters: PDFName[]): Uint8Array {
  if (preFilters.length === 0 && !stream.transform) return stream.getContents();
  const dict = PDFDict.withContext(stream.dict.context);
  if (preFilters.length > 0) dict.set(N.Filter, stream.dict.context.obj(preFilters));
  return decodePDFRawStream(PDFRawStream.of(dict, stream.getContents(), stream.transform)).decode();
}

function defaultIdentityDecode(dict: PDFDict, comps: number): boolean {
  const decode = dict.lookup(N.Decode);
  if (!(decode instanceof PDFArray)) return true;
  if (decode.size() !== comps * 2) return false;
  for (let i = 0; i < decode.size(); i++) {
    const v = decode.lookup(i);
    if (!(v instanceof PDFNumber)) return false;
    if (v.asNumber() !== (i % 2 === 0 ? 0 : 1)) return false;
  }
  return true;
}

/** Decodes a lossless / unfiltered raster image to an 8-bit PNG (RGB or Grayscale) for re-encoding. */
function decodeRasterToPng(
  stream: PDFRawStream,
  width: number,
  height: number,
  filters: PDFName[],
): Uint8Array | null {
  if (width * height > MAX_DECODE_PIXELS) return null;
  const d = stream.dict;
  const bpc = num(d, N.BitsPerComponent) ?? 8;
  const predictor = predictorOf(d, filters);

  // Raw/Flate CMYK 8-bit -> RGB.
  if (isCmykImage(d)) {
    if (bpc !== 8) return null;
    const dk = decodeKind(d, { kind: 'cmyk' }, bpc);
    if (dk === 'custom') return null;
    const raw = decodePDFRawStream(stream).decode();
    const unpred = predictor ? unpredict(raw, predictor) : raw;
    if (unpred.length < width * height * 4) return null;
    const samples = unpred.subarray(0, width * height * 4);
    if (dk === 'inverted') invert(samples);
    return encodePng(width, height, 3, cmykToRgb(samples), { fast: true });
  }

  const color = resolveColorSpace(d.lookup(N.ColorSpace));
  if (!color) return null;
  if (![1, 2, 4, 8].includes(bpc)) return null;
  const dk = decodeKind(d, color, bpc);
  if (dk === 'custom') return null;

  const raw = decodePDFRawStream(stream).decode();
  const data = predictor ? unpredict(raw, predictor) : raw;

  if (color.kind === 'indexed') {
    const indexes = unpackSamples(data, width, height, 1, bpc, false);
    const pixels = expandPalette(indexes, color.palette, color.base, color.hival);
    return encodePng(width, height, color.base, pixels, { fast: true });
  }

  const comps: 1 | 3 = color.kind === 'gray' ? 1 : 3;
  const pixels = unpackSamples(data, width, height, comps, bpc, true);
  if (dk === 'inverted') invert(pixels);
  return encodePng(width, height, comps, pixels, { fast: true });
}

type PreparedMask =
  { kind: 'drop' } | { kind: 'replace'; bytes: Uint8Array; width: number; height: number } | null;

function prepareSoftMask(smask: PDFRawStream, targetW: number, targetH: number): PreparedMask {
  try {
    const plan = classifySoftMask(smask);
    if (!plan) return null;
    const decoded = decodePDFRawStream(smask).decode();
    const unpred = plan.predictor ? unpredict(decoded, plan.predictor) : decoded;
    const alpha = unpackSamples(unpred, plan.width, plan.height, 1, plan.bpc, true);
    if (plan.inverted) invert(alpha);
    if (isOpaquePlane(alpha)) return { kind: 'drop' };

    const needResize = plan.width !== targetW || plan.height !== targetH;
    const filters = imageFilters(smask.dict);
    if (!needResize && filters.length === 1 && filters[0] === N.FlateDecode && !plan.inverted) {
      return null;
    }

    const resized = needResize
      ? downsamplePlane(alpha, plan.width, plan.height, targetW, targetH)
      : alpha;
    const compressed = zlibSync(resized, { level: 9 });
    if (compressed.length >= smask.getContentsSize() && !needResize) return null;
    return { kind: 'replace', bytes: compressed, width: targetW, height: targetH };
  } catch {
    return null;
  }
}

function applySoftMaskUpdate(
  doc: PDFDocument,
  imageStream: PDFRawStream,
  smaskRef: PDFRef | null,
  smaskStream: PDFRawStream,
  prepared: Exclude<PreparedMask, null>,
  smaskRefCounts: Map<string, number>,
): void {
  if (prepared.kind === 'drop') {
    imageStream.dict.delete(N.SMask);
    return;
  }

  const count = smaskRef ? (smaskRefCounts.get(smaskRef.toString()) ?? 1) : 1;
  const target =
    count <= 1 ? smaskStream : PDFRawStream.of(PDFDict.withContext(doc.context), prepared.bytes);

  target.updateContents(prepared.bytes);
  target.dict.set(N.Width, PDFNumber.of(prepared.width));
  target.dict.set(N.Height, PDFNumber.of(prepared.height));
  target.dict.set(N.ColorSpace, N.DeviceGray);
  target.dict.set(N.BitsPerComponent, PDFNumber.of(8));
  target.dict.set(N.Filter, N.FlateDecode);
  target.dict.delete(N.DecodeParms);
  target.dict.delete(N.Decode);

  if (count > 1 && smaskRef) {
    const newRef = doc.context.register(target);
    imageStream.dict.set(N.SMask, newRef);
    smaskRefCounts.set(smaskRef.toString(), count - 1);
  }
}

/** Losslessly Flate-compresses an unfiltered/legacy image stream if it reduces byte size. */
function losslesslyCompressRaster(stream: PDFRawStream, filters: PDFName[]): boolean {
  if (stream.transform) return false;
  if (filters.length === 1 && filters[0] === N.FlateDecode) return false;
  if (stream.dict.has(N.DecodeParms)) return false;
  try {
    const raw = filters.length === 0 ? stream.getContents() : decodePDFRawStream(stream).decode();
    const flated = zlibSync(raw, { level: 9 });
    if (flated.length + 24 < stream.getContentsSize()) {
      stream.updateContents(flated);
      stream.dict.set(N.Filter, N.FlateDecode);
      return true;
    }
  } catch {
    // Leave unreadable streams alone.
  }
  return false;
}

/**
 * Compresses images and optimizes structure in place across the whole PDF.
 * Callers should save the document with `savePdfBytes` and keep it whenever the output
 * bytes are smaller than the input file.
 */
export async function compressPdfImages(
  doc: PDFDocument,
  level: Level,
  reencode: ReencodeJpeg,
  onProgress: (fraction: number) => void,
): Promise<CompressStats> {
  let optimized =
    stripEditorJunk(doc) + pruneUnusedPageResources(doc) + pruneUnreachableObjects(doc);

  const smaskRefCounts = countSmaskRefs(doc);
  const candidates: [PDFRef, PDFRawStream][] = [];
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || !isImageStream(obj)) continue;
    if (obj.dict.lookup(N.ImageMask)?.toString() === 'true') continue;
    if (smaskRefCounts.has(ref.toString())) continue;
    candidates.push([ref, obj]);
  }

  const stats: CompressStats = { images: 0, recompressed: 0, optimized };

  for (const [i, [, stream]] of candidates.entries()) {
    const d = stream.dict;
    const width = num(d, N.Width);
    const height = num(d, N.Height);
    if (!width || !height || width < 1 || height < 1) {
      onProgress((i + 1) / Math.max(1, candidates.length));
      continue;
    }

    const filters = imageFilters(d);
    const last = filters[filters.length - 1];
    const preFilters = filters.slice(0, -1);
    const rawSmask = d.get(N.SMask);
    const smaskRef = rawSmask instanceof PDFRef ? rawSmask : null;
    const smaskObj = d.lookup(N.SMask);
    const smask = smaskObj instanceof PDFRawStream ? smaskObj : null;
    const origBaseSize = stream.getContentsSize();
    const origSmaskSize = smask ? smask.getContentsSize() : 0;

    if (last === N.DCTDecode) {
      const comps = isCmykImage(d) ? 4 : 3;
      const gray = d.lookup(N.ColorSpace) === N.DeviceGray;
      const canHandle =
        !isCmykImage(d) &&
        preFilters.every((f) => DECODABLE.has(f)) &&
        defaultIdentityDecode(d, gray ? 1 : comps);

      if (canHandle) {
        stats.images++;
        try {
          const jpegBytes = partiallyDecoded(stream, preFilters);
          const out = await reencode(jpegBytes, {
            format: 'jpeg',
            width,
            height,
            maxEdge: level.maxEdge,
            quality: level.quality,
          });
          const smaskPrep = smask ? prepareSoftMask(smask, out.width, out.height) : null;
          const baseImproved =
            out.bytes.length < origBaseSize * 0.98 && origBaseSize - out.bytes.length >= 256;
          const nextBaseSize = baseImproved ? out.bytes.length : origBaseSize;
          const nextSmaskSize =
            smaskPrep?.kind === 'drop'
              ? 0
              : smaskPrep?.kind === 'replace'
                ? smaskPrep.bytes.length
                : origSmaskSize;

          if (
            baseImproved ||
            (smaskPrep && nextBaseSize + nextSmaskSize < origBaseSize + origSmaskSize - 256)
          ) {
            if (baseImproved) {
              stream.updateContents(out.bytes);
              d.set(N.Width, PDFNumber.of(out.width));
              d.set(N.Height, PDFNumber.of(out.height));
              d.set(N.ColorSpace, N.DeviceRGB);
              d.set(N.BitsPerComponent, PDFNumber.of(8));
              d.set(N.Filter, N.DCTDecode);
              d.delete(N.DecodeParms);
              d.delete(N.Decode);
            }
            if (smask && smaskPrep) {
              applySoftMaskUpdate(doc, stream, smaskRef, smask, smaskPrep, smaskRefCounts);
            }
            stats.recompressed++;
          }
        } catch {
          // Leave unreadable JPEGs untouched, still try opaque/oversized SMask cleanup below.
          if (smask) {
            const smaskPrep = prepareSoftMask(smask, width, height);
            if (
              smaskPrep &&
              (smaskPrep.kind === 'drop' || smaskPrep.bytes.length < origSmaskSize - 256)
            ) {
              applySoftMaskUpdate(doc, stream, smaskRef, smask, smaskPrep, smaskRefCounts);
              stats.recompressed++;
            }
          }
        }
      }
    } else if (filters.every((f) => DECODABLE.has(f))) {
      stats.images++;
      const smallLossless =
        origBaseSize <= SMALL_LOSSLESS_BYTES && width * height <= SMALL_LOSSLESS_PIXELS;
      let handled = false;
      if (!smallLossless) {
        try {
          const png = decodeRasterToPng(stream, width, height, filters);
          if (png) {
            const out = await reencode(png, {
              format: 'png',
              width,
              height,
              maxEdge: level.maxEdge,
              quality: level.quality,
            });
            const smaskPrep = smask ? prepareSoftMask(smask, out.width, out.height) : null;
            const nextSmaskSize =
              smaskPrep?.kind === 'drop'
                ? 0
                : smaskPrep?.kind === 'replace'
                  ? smaskPrep.bytes.length
                  : origSmaskSize;

            if (out.bytes.length + nextSmaskSize < (origBaseSize + origSmaskSize) * 0.96 - 256) {
              stream.updateContents(out.bytes);
              d.set(N.Width, PDFNumber.of(out.width));
              d.set(N.Height, PDFNumber.of(out.height));
              d.set(N.ColorSpace, N.DeviceRGB);
              d.set(N.BitsPerComponent, PDFNumber.of(8));
              d.set(N.Filter, N.DCTDecode);
              d.delete(N.DecodeParms);
              d.delete(N.Decode);
              if (smask && smaskPrep) {
                applySoftMaskUpdate(doc, stream, smaskRef, smask, smaskPrep, smaskRefCounts);
              }
              stats.recompressed++;
              handled = true;
            }
          }
        } catch {
          // Fall through to lossless Flate optimization.
        }
      }

      if (!handled) {
        if (losslesslyCompressRaster(stream, filters)) stats.recompressed++;
        if (smask) {
          const smaskPrep = prepareSoftMask(smask, width, height);
          if (
            smaskPrep &&
            (smaskPrep.kind === 'drop' || smaskPrep.bytes.length < origSmaskSize - 256)
          ) {
            applySoftMaskUpdate(doc, stream, smaskRef, smask, smaskPrep, smaskRefCounts);
            stats.recompressed++;
          }
        }
      }
    }

    onProgress((i + 1) / Math.max(1, candidates.length));
  }

  if (candidates.length === 0) onProgress(1);

  optimized += compressNonImageStreams(doc) + deduplicateStreams(doc);
  optimized += pruneUnreachableObjects(doc);
  stats.optimized = optimized;
  return stats;
}

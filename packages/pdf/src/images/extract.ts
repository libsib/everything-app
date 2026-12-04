/**
 * Pulls the embedded images out of a loaded PDF, without re-rendering pages.
 *
 * - JPEG (/DCTDecode) and JPEG 2000 (/JPXDecode) streams are copied byte-for-byte.
 * - Flate / unfiltered gray, RGB and simple palette images (optionally with an /SMask
 *   alpha channel) are decoded and re-encoded as lossless PNG.
 * - Everything else (CCITT, JBIG2, masks, CMYK raw, 16-bit…) is counted as skipped.
 *
 * Pure: works on a PDFDocument, no Expo imports, so the bun check can run it.
 */
import { isImageStream } from '@/core/pdf/images';
import {
  decodePDFRawStream,
  PDFDict,
  PDFName,
  PDFRawStream,
  PDFRef,
  type PDFDocument,
} from '@/core/pdf/pdfLib';

import { classifyImage, classifySoftMask, type ImagePlan, type SkipReason } from './classify';
import { encodePng, type PngChannels } from './png';
import { addAlpha, expandPalette, invert, resizePlane, unpackSamples, unpredict } from './pixels';

export type ExtractedFormat = 'jpeg' | 'png' | 'jp2';

export type ExtractedImage = {
  /** Object reference, e.g. "12 0 R": unique per image in the file. */
  id: string;
  /** 1-based pages the image appears on, ascending. */
  pages: number[];
  width: number;
  height: number;
  format: ExtractedFormat;
  bytes: Uint8Array;
  /** CMYK JPEG: some viewers show these with inverted colours. */
  cmyk: boolean;
};

export type ExtractSummary = {
  /** Image XObjects found on pages (each counted once). */
  found: number;
  exported: number;
  skipped: number;
  skippedBy: Partial<Record<SkipReason, number>>;
};

const N = {
  Resources: PDFName.of('Resources'),
  XObject: PDFName.of('XObject'),
  Pattern: PDFName.of('Pattern'),
  Subtype: PDFName.of('Subtype'),
  Form: PDFName.of('Form'),
  Filter: PDFName.of('Filter'),
};

/** Max Form XObject nesting we follow (guards against pathological files). */
const MAX_DEPTH = 32;

type Found = { ref: PDFRef; stream: PDFRawStream; pages: Set<number> };

/**
 * Finds every image XObject used by the pages, following Form XObjects and tiling
 * patterns recursively. Images are de-duplicated by object reference.
 */
export function findPageImages(doc: PDFDocument): Found[] {
  const found = new Map<string, Found>();
  const ctx = doc.context;

  const walkResources = (res: PDFDict, page: number, seen: Set<string>, depth: number) => {
    if (depth > MAX_DEPTH) return;
    for (const key of [N.XObject, N.Pattern]) {
      const group = res.lookup(key);
      if (!(group instanceof PDFDict)) continue;
      for (const [, value] of group.entries()) {
        if (!(value instanceof PDFRef)) continue; // streams are always indirect
        const id = value.toString();
        let obj;
        try {
          obj = ctx.lookup(value);
        } catch {
          continue;
        }
        if (!(obj instanceof PDFRawStream)) continue;
        if (key === N.XObject && isImageStream(obj)) {
          const entry = found.get(id) ?? { ref: value, stream: obj, pages: new Set<number>() };
          entry.pages.add(page);
          found.set(id, entry);
          continue;
        }
        // Form XObject or tiling pattern: look inside its own resources.
        if (seen.has(id)) continue;
        seen.add(id);
        const inner = obj.dict.lookup(N.Resources);
        if (inner instanceof PDFDict) walkResources(inner, page, seen, depth + 1);
      }
    }
  };

  doc.getPages().forEach((page, i) => {
    try {
      const res = page.node.Resources();
      if (res) walkResources(res, i + 1, new Set(), 0);
    } catch {
      // A broken page shouldn't stop the others.
    }
  });

  return [...found.values()];
}

/** Bytes of a stream after only `filters` (the ones before DCT/JPX), decrypting if needed. */
function partiallyDecoded(stream: PDFRawStream, filters: PDFName[]): Uint8Array {
  if (filters.length === 0 && !stream.transform) return stream.getContents();
  const dict = PDFDict.withContext(stream.dict.context);
  if (filters.length > 0) dict.set(N.Filter, stream.dict.context.obj(filters));
  return decodePDFRawStream(PDFRawStream.of(dict, stream.getContents(), stream.transform)).decode();
}

function decodeSamples(stream: PDFRawStream, predictor: Parameters<typeof unpredict>[1] | null) {
  const data = decodePDFRawStream(stream).decode();
  return predictor ? unpredict(data, predictor) : data;
}

/** Decoded 0..255 alpha plane resized to the image, or null if the mask isn't usable. */
function softMaskAlpha(smask: PDFRawStream, width: number, height: number): Uint8Array | null {
  try {
    const plan = classifySoftMask(smask);
    if (!plan) return null;
    const data = decodeSamples(smask, plan.predictor);
    const alpha = unpackSamples(data, plan.width, plan.height, 1, plan.bpc, true);
    if (plan.inverted) invert(alpha);
    return resizePlane(alpha, plan.width, plan.height, width, height);
  } catch {
    return null;
  }
}

function toPng(stream: PDFRawStream, plan: Extract<ImagePlan, { kind: 'png' }>): Uint8Array {
  const { width, height, bpc, color } = plan;
  const data = decodeSamples(stream, plan.predictor);

  let comps: 1 | 3;
  let pixels: Uint8Array;
  if (color.kind === 'indexed') {
    const indexes = unpackSamples(data, width, height, 1, bpc, false);
    pixels = expandPalette(indexes, color.palette, color.base, color.hival);
    comps = color.base;
  } else {
    comps = color.kind === 'gray' ? 1 : 3;
    pixels = unpackSamples(data, width, height, comps, bpc, true);
    if (plan.inverted) invert(pixels);
  }

  const alpha = plan.smask ? softMaskAlpha(plan.smask, width, height) : null;
  if (alpha) {
    return encodePng(width, height, (comps + 1) as PngChannels, addAlpha(pixels, comps, alpha));
  }
  return encodePng(width, height, comps, pixels);
}

/** Exports one image, or returns why it was skipped. Never throws. */
export function extractImage(
  stream: PDFRawStream,
):
  | { format: ExtractedFormat; width: number; height: number; bytes: Uint8Array; cmyk: boolean }
  | { skip: SkipReason } {
  const plan = classifyImage(stream);
  try {
    switch (plan.kind) {
      case 'jpeg':
        return {
          format: 'jpeg',
          width: plan.width,
          height: plan.height,
          bytes: partiallyDecoded(stream, plan.preFilters),
          cmyk: plan.cmyk,
        };
      case 'jp2':
        return {
          format: 'jp2',
          width: plan.width,
          height: plan.height,
          bytes: partiallyDecoded(stream, plan.preFilters),
          cmyk: false,
        };
      case 'png':
        return {
          format: 'png',
          width: plan.width,
          height: plan.height,
          bytes: toPng(stream, plan),
          cmyk: false,
        };
      default:
        return { skip: plan.reason };
    }
  } catch {
    return { skip: 'unreadable' };
  }
}

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Extracts every page image. `onImage` receives each exported image as soon as it's ready
 * (so callers can write it out and drop the bytes); `onProgress` gets 0..1.
 */
export async function extractImages(
  doc: PDFDocument,
  {
    onImage,
    onProgress,
  }: {
    onImage: (image: ExtractedImage) => Promise<void> | void;
    onProgress?: (fraction: number) => void;
  },
): Promise<ExtractSummary> {
  const found = findPageImages(doc);
  const summary: ExtractSummary = { found: found.length, exported: 0, skipped: 0, skippedBy: {} };

  for (const [i, entry] of found.entries()) {
    // Let the UI breathe between images: decoding + PNG encoding is synchronous work.
    await nextTick();
    const out = extractImage(entry.stream);
    if ('skip' in out) {
      summary.skipped++;
      summary.skippedBy[out.skip] = (summary.skippedBy[out.skip] ?? 0) + 1;
    } else {
      await onImage({
        id: entry.ref.toString(),
        pages: [...entry.pages].sort((a, b) => a - b),
        ...out,
      });
      summary.exported++;
    }
    onProgress?.((i + 1) / found.length);
  }
  return summary;
}

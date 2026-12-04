/**
 * Decides how (or whether) an image XObject can be exported, from its dictionary alone.
 * Imports the pure PDF modules directly (not '@/core/pdf') so the bun check can run it.
 */
import { imageFilters, isCmykImage } from '@/core/pdf/images';
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  PDFString,
} from '@/core/pdf/pdfLib';

import type { PredictorParams } from './pixels';

const name = (s: string) => PDFName.of(s);
const N = {
  Width: name('Width'),
  Height: name('Height'),
  BitsPerComponent: name('BitsPerComponent'),
  ColorSpace: name('ColorSpace'),
  ImageMask: name('ImageMask'),
  Decode: name('Decode'),
  DecodeParms: name('DecodeParms'),
  SMask: name('SMask'),
  Predictor: name('Predictor'),
  Colors: name('Colors'),
  Columns: name('Columns'),
  N: name('N'),
  DCTDecode: name('DCTDecode'),
  JPXDecode: name('JPXDecode'),
  CCITTFaxDecode: name('CCITTFaxDecode'),
  JBIG2Decode: name('JBIG2Decode'),
  FlateDecode: name('FlateDecode'),
  LZWDecode: name('LZWDecode'),
  DeviceGray: name('DeviceGray'),
  DeviceRGB: name('DeviceRGB'),
  CalGray: name('CalGray'),
  CalRGB: name('CalRGB'),
  ICCBased: name('ICCBased'),
  Indexed: name('Indexed'),
};

/** Filters pdf-lib can decode for us. */
const DECODABLE = new Set(
  ['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode'].map(name),
);

/** Images above this many pixels are skipped: decoding them could run the phone out of memory. */
export const MAX_DECODE_PIXELS = 40_000_000;

export type SkipReason =
  | 'unsupported-filter'
  | 'unsupported-color'
  | 'unsupported-depth'
  | 'mask'
  | 'custom-decode'
  | 'too-large'
  | 'invalid'
  | 'unreadable';

export type ColorModel =
  | { kind: 'gray' }
  | { kind: 'rgb' }
  | { kind: 'indexed'; base: 1 | 3; hival: number; palette: Uint8Array };

export type ImagePlan =
  | { kind: 'jpeg'; width: number; height: number; cmyk: boolean; preFilters: PDFName[] }
  | { kind: 'jp2'; width: number; height: number; preFilters: PDFName[] }
  | {
      kind: 'png';
      width: number;
      height: number;
      bpc: number;
      color: ColorModel;
      /** `/Decode [1 0 …]`: samples are stored inverted. */
      inverted: boolean;
      predictor: PredictorParams | null;
      smask: PDFRawStream | null;
    }
  | { kind: 'skip'; reason: SkipReason };

const skip = (reason: SkipReason): ImagePlan => ({ kind: 'skip', reason });

function num(dict: PDFDict, key: PDFName): number | undefined {
  const v = dict.lookup(key);
  return v instanceof PDFNumber ? v.asNumber() : undefined;
}

function stringBytes(obj: unknown): Uint8Array | null {
  if (obj instanceof PDFString || obj instanceof PDFHexString) return obj.asBytes();
  if (obj instanceof PDFRawStream) return decodePDFRawStream(obj).decode();
  return null;
}

/** Number of colour components for gray/RGB-like spaces, or null if unsupported. */
function baseComps(cs: unknown): 1 | 3 | null {
  if (cs === N.DeviceGray || cs === N.CalGray) return 1;
  if (cs === N.DeviceRGB || cs === N.CalRGB) return 3;
  if (cs instanceof PDFArray) {
    const family = cs.lookup(0);
    if (family === N.CalGray) return 1;
    if (family === N.CalRGB) return 3;
    if (family === N.ICCBased) {
      const icc = cs.lookup(1);
      const n = icc instanceof PDFStream ? icc.dict.lookup(N.N) : undefined;
      const count = n instanceof PDFNumber ? n.asNumber() : 0;
      if (count === 1) return 1;
      if (count === 3) return 3;
    }
  }
  return null;
}

/** Resolves an image /ColorSpace to something we can turn into PNG pixels. */
export function resolveColorSpace(cs: unknown): ColorModel | null {
  const comps = baseComps(cs);
  if (comps === 1) return { kind: 'gray' };
  if (comps === 3) return { kind: 'rgb' };
  if (cs instanceof PDFArray && cs.lookup(0) === N.Indexed && cs.size() >= 4) {
    const base = baseComps(cs.lookup(1));
    const hivalObj = cs.lookup(2);
    const palette = stringBytes(cs.lookup(3));
    if (!base || !(hivalObj instanceof PDFNumber) || !palette) return null;
    const hival = Math.max(0, Math.min(255, Math.floor(hivalObj.asNumber())));
    return { kind: 'indexed', base, hival, palette };
  }
  return null;
}

/** Reads /Decode: 'default', 'inverted' (gray/RGB [1 0 …]) or 'custom'. */
function decodeKind(
  dict: PDFDict,
  color: ColorModel,
  bpc: number,
): 'default' | 'inverted' | 'custom' {
  const decode = dict.lookup(N.Decode);
  if (!(decode instanceof PDFArray)) return 'default';
  const values: number[] = [];
  for (let i = 0; i < decode.size(); i++) {
    const v = decode.lookup(i);
    if (!(v instanceof PDFNumber)) return 'custom';
    values.push(v.asNumber());
  }
  if (color.kind === 'indexed') {
    return values.length === 2 && values[0] === 0 && values[1] === (1 << bpc) - 1
      ? 'default'
      : 'custom';
  }
  const pairs = color.kind === 'gray' ? 1 : 3;
  if (values.length !== pairs * 2) return 'custom';
  const isPair = (lo: number, hi: number) => values.every((v, i) => v === (i % 2 === 0 ? lo : hi));
  if (isPair(0, 1)) return 'default';
  if (isPair(1, 0)) return 'inverted';
  return 'custom';
}

/** The /DecodeParms entry that belongs to the last filter (where predictors live). */
function lastDecodeParms(dict: PDFDict, filterCount: number): PDFDict | undefined {
  const parms = dict.lookup(N.DecodeParms);
  if (parms instanceof PDFDict) return parms;
  if (parms instanceof PDFArray && filterCount > 0) {
    const p = parms.lookup(filterCount - 1);
    return p instanceof PDFDict ? p : undefined;
  }
  return undefined;
}

function predictorOf(dict: PDFDict, filters: PDFName[]): PredictorParams | null {
  const last = filters[filters.length - 1];
  if (last !== N.FlateDecode && last !== N.LZWDecode) return null;
  const parms = lastDecodeParms(dict, filters.length);
  if (!parms) return null;
  const predictor = num(parms, N.Predictor) ?? 1;
  if (predictor <= 1) return null;
  return {
    predictor,
    colors: num(parms, N.Colors) ?? 1,
    bitsPerComponent: num(parms, N.BitsPerComponent) ?? 8,
    columns: num(parms, N.Columns) ?? 1,
  };
}

/** Classifies an image XObject stream. Never throws: odd input comes back as a skip. */
export function classifyImage(stream: PDFRawStream): ImagePlan {
  try {
    const d = stream.dict;
    const width = num(d, N.Width);
    const height = num(d, N.Height);
    if (!width || !height || width < 1 || height < 1) return skip('invalid');
    if (d.lookup(N.ImageMask)?.toString() === 'true') return skip('mask');

    const filters = imageFilters(d);
    const last = filters[filters.length - 1];
    const before = filters.slice(0, -1);
    const prefixDecodable = before.every((f) => DECODABLE.has(f));

    if (last === N.DCTDecode) {
      if (!prefixDecodable) return skip('unsupported-filter');
      return { kind: 'jpeg', width, height, cmyk: isCmykImage(d), preFilters: before };
    }
    if (last === N.JPXDecode) {
      if (!prefixDecodable) return skip('unsupported-filter');
      return { kind: 'jp2', width, height, preFilters: before };
    }
    if (!filters.every((f) => DECODABLE.has(f))) return skip('unsupported-filter');

    const color = resolveColorSpace(d.lookup(N.ColorSpace));
    if (!color) return skip('unsupported-color');

    const bpc = num(d, N.BitsPerComponent) ?? 8;
    if (bpc === 16 || ![1, 2, 4, 8].includes(bpc)) return skip('unsupported-depth');
    // 1-bit gray without a palette is usually a stencil/scan mask; we only take 8-bit gray/RGB.
    if (color.kind !== 'indexed' && bpc !== 8) return skip('unsupported-depth');

    const decode = decodeKind(d, color, bpc);
    if (decode === 'custom') return skip('custom-decode');
    if (width * height > MAX_DECODE_PIXELS) return skip('too-large');

    const smaskObj = d.lookup(N.SMask);
    return {
      kind: 'png',
      width,
      height,
      bpc,
      color,
      inverted: decode === 'inverted',
      predictor: predictorOf(d, filters),
      smask: smaskObj instanceof PDFRawStream ? smaskObj : null,
    };
  } catch {
    return skip('invalid');
  }
}

/** Plan for a soft mask (/SMask): 8-bit (or 1/2/4-bit) DeviceGray via decodable filters. */
export function classifySoftMask(stream: PDFRawStream): {
  width: number;
  height: number;
  bpc: number;
  inverted: boolean;
  predictor: PredictorParams | null;
} | null {
  const d = stream.dict;
  const width = num(d, N.Width);
  const height = num(d, N.Height);
  const bpc = num(d, N.BitsPerComponent) ?? 8;
  if (!width || !height || ![1, 2, 4, 8].includes(bpc)) return null;
  const filters = imageFilters(d);
  if (!filters.every((f) => DECODABLE.has(f))) return null;
  if (baseComps(d.lookup(N.ColorSpace) ?? N.DeviceGray) !== 1) return null;
  const decode = decodeKind(d, { kind: 'gray' }, bpc);
  if (decode === 'custom') return null;
  if (width * height > MAX_DECODE_PIXELS) return null;
  return {
    width,
    height,
    bpc,
    inverted: decode === 'inverted',
    predictor: predictorOf(d, filters),
  };
}

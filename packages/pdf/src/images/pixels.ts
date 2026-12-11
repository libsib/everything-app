/**
 * Pure pixel helpers for turning decoded PDF image samples into 8-bit pixels.
 */
import { paeth } from './png';

export type PredictorParams = {
  /** 1 = none, 2 = TIFF, >= 10 = PNG (row filter byte chosen per row). */
  predictor: number;
  colors: number;
  bitsPerComponent: number;
  columns: number;
};

/**
 * Reverses the /DecodeParms predictor applied before Flate/LZW compression.
 * PNG predictors (>= 10) support any bit depth; TIFF predictor 2 only 8-bit samples.
 * Throws on anything else so the caller can skip the image.
 */
export function unpredict(data: Uint8Array, p: PredictorParams): Uint8Array {
  if (p.predictor <= 1) return data;
  const bitsPerPixel = p.colors * p.bitsPerComponent;
  const rowBytes = Math.ceil((bitsPerPixel * p.columns) / 8);
  const bpp = Math.max(1, Math.ceil(bitsPerPixel / 8));

  if (p.predictor === 2) {
    if (p.bitsPerComponent !== 8) throw new Error('TIFF predictor needs 8-bit samples');
    const out = data.slice();
    for (let start = 0; start + rowBytes <= out.length; start += rowBytes) {
      for (let i = bpp; i < rowBytes; i++)
        out[start + i] = (out[start + i] + out[start + i - bpp]) & 0xff;
    }
    return out;
  }

  if (p.predictor < 10) throw new Error(`Unsupported predictor ${p.predictor}`);

  const rows = Math.floor(data.length / (rowBytes + 1));
  const out = new Uint8Array(rows * rowBytes);
  for (let y = 0; y < rows; y++) {
    const type = data[y * (rowBytes + 1)];
    const src = y * (rowBytes + 1) + 1;
    const dst = y * rowBytes;
    const up = dst - rowBytes;
    for (let i = 0; i < rowBytes; i++) {
      const x = data[src + i];
      const a = i >= bpp ? out[dst + i - bpp] : 0;
      const b = y > 0 ? out[up + i] : 0;
      const c = y > 0 && i >= bpp ? out[up + i - bpp] : 0;
      let v: number;
      if (type === 0) v = x;
      else if (type === 1) v = x + a;
      else if (type === 2) v = x + b;
      else if (type === 3) v = x + ((a + b) >> 1);
      else if (type === 4) v = x + paeth(a, b, c);
      else throw new Error(`Bad PNG row filter ${type}`);
      out[dst + i] = v & 0xff;
    }
  }
  return out;
}

/**
 * Unpacks `width * height * comps` samples of `bpc` bits (rows padded to whole bytes, as
 * in PDF) into one byte per sample. Missing trailing data reads as 0.
 * `scale`: stretch values to 0..255 (colour samples); off for palette indexes.
 */
export function unpackSamples(
  data: Uint8Array,
  width: number,
  height: number,
  comps: number,
  bpc: number,
  scale: boolean,
): Uint8Array {
  const perRow = width * comps;
  if (bpc === 8) {
    const out = new Uint8Array(perRow * height);
    out.set(data.subarray(0, Math.min(data.length, out.length)));
    return out;
  }
  if (bpc !== 1 && bpc !== 2 && bpc !== 4) throw new Error(`Unsupported bit depth ${bpc}`);
  const rowBytes = Math.ceil((perRow * bpc) / 8);
  const max = (1 << bpc) - 1;
  const factor = scale ? 255 / max : 1;
  const out = new Uint8Array(perRow * height);
  for (let y = 0; y < height; y++) {
    for (let i = 0; i < perRow; i++) {
      const bit = i * bpc;
      const byte = data[y * rowBytes + (bit >> 3)] ?? 0;
      const v = (byte >> (8 - bpc - (bit & 7))) & max;
      out[y * perRow + i] = scale ? Math.round(v * factor) : v;
    }
  }
  return out;
}

/** Inverts 8-bit samples in place (a `/Decode [1 0 …]` array). */
export function invert(samples: Uint8Array): void {
  for (let i = 0; i < samples.length; i++) samples[i] = 255 - samples[i];
}

/**
 * Expands palette indexes to colours. `palette` holds `hival + 1` entries of `baseComps`
 * bytes each (1 = gray, 3 = RGB); out-of-range indexes clamp to the last entry, and a
 * short palette pads with black.
 */
export function expandPalette(
  indexes: Uint8Array,
  palette: Uint8Array,
  baseComps: 1 | 3,
  hival: number,
): Uint8Array {
  const out = new Uint8Array(indexes.length * baseComps);
  for (let i = 0; i < indexes.length; i++) {
    const idx = Math.min(indexes[i], hival) * baseComps;
    for (let c = 0; c < baseComps; c++) out[i * baseComps + c] = palette[idx + c] ?? 0;
  }
  return out;
}

/** Nearest-neighbour resize of a single-channel plane (soft masks can differ in size). */
export function resizePlane(
  plane: Uint8Array,
  fromW: number,
  fromH: number,
  toW: number,
  toH: number,
): Uint8Array {
  if (fromW === toW && fromH === toH) return plane;
  const out = new Uint8Array(toW * toH);
  for (let y = 0; y < toH; y++) {
    const sy = Math.min(fromH - 1, Math.floor((y * fromH) / toH));
    for (let x = 0; x < toW; x++) {
      const sx = Math.min(fromW - 1, Math.floor((x * fromW) / toW));
      out[y * toW + x] = plane[sy * fromW + sx];
    }
  }
  return out;
}

/**
 * Downsamples an 8-bit single-channel plane cleanly using bilinear interpolation
 * (falls back to `resizePlane` when either dimension grows).
 */
export function downsamplePlane(
  plane: Uint8Array,
  fromW: number,
  fromH: number,
  toW: number,
  toH: number,
): Uint8Array {
  if (fromW === toW && fromH === toH) return plane;
  if (toW > fromW || toH > fromH) return resizePlane(plane, fromW, fromH, toW, toH);
  const out = new Uint8Array(toW * toH);
  const xRatio = (fromW - 1) / Math.max(1, toW - 1);
  const yRatio = (fromH - 1) / Math.max(1, toH - 1);
  for (let y = 0; y < toH; y++) {
    const fy = toH === 1 ? (fromH - 1) * 0.5 : y * yRatio;
    const y0 = Math.floor(fy);
    const y1 = Math.min(fromH - 1, y0 + 1);
    const dy = fy - y0;
    for (let x = 0; x < toW; x++) {
      const fx = toW === 1 ? (fromW - 1) * 0.5 : x * xRatio;
      const x0 = Math.floor(fx);
      const x1 = Math.min(fromW - 1, x0 + 1);
      const dx = fx - x0;
      const a = plane[y0 * fromW + x0];
      const b = plane[y0 * fromW + x1];
      const c = plane[y1 * fromW + x0];
      const d = plane[y1 * fromW + x1];
      const top = a + (b - a) * dx;
      const bot = c + (d - c) * dx;
      out[y * toW + x] = Math.round(top + (bot - top) * dy);
    }
  }
  return out;
}

/** True when every alpha byte in an 8-bit mask is effectively opaque (>= `threshold`). */
export function isOpaquePlane(plane: Uint8Array, threshold = 254): boolean {
  for (let i = 0; i < plane.length; i++) {
    if (plane[i] < threshold) return false;
  }
  return true;
}

/** Converts 8-bit 4-channel PDF DeviceCMYK pixels to 3-channel RGB. */
export function cmykToRgb(cmyk: Uint8Array): Uint8Array {
  const pixels = Math.floor(cmyk.length / 4);
  const rgb = new Uint8Array(pixels * 3);
  for (let i = 0; i < pixels; i++) {
    const s = i * 4;
    const d = i * 3;
    const invK = 255 - cmyk[s + 3];
    rgb[d] = Math.round(((255 - cmyk[s]) * invK) / 255);
    rgb[d + 1] = Math.round(((255 - cmyk[s + 1]) * invK) / 255);
    rgb[d + 2] = Math.round(((255 - cmyk[s + 2]) * invK) / 255);
  }
  return rgb;
}

/** Interleaves an alpha plane after each pixel's `comps` colour samples. */
export function addAlpha(color: Uint8Array, comps: number, alpha: Uint8Array): Uint8Array {
  const pixels = alpha.length;
  const out = new Uint8Array(pixels * (comps + 1));
  for (let i = 0; i < pixels; i++) {
    for (let c = 0; c < comps; c++) out[i * (comps + 1) + c] = color[i * comps + c];
    out[i * (comps + 1) + comps] = alpha[i];
  }
  return out;
}

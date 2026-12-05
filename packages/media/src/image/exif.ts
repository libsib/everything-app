/**
 * Minimal, dependency-free EXIF reader for JPEG files.
 *
 * Walks the JPEG markers up to the first APP1 "Exif" segment, then reads the
 * TIFF structure (IFD0 → Exif IFD + GPS IFD) in either byte order. Every read is
 * bounds-checked; malformed or truncated input yields an empty result, never a throw.
 */

export type GpsInfo = { latitude: number; longitude: number; altitude?: number };

export type ExifInfo = {
  make?: string;
  model?: string;
  lensModel?: string;
  dateTimeOriginal?: string;
  offsetTimeOriginal?: string;
  /** Seconds, e.g. 0.008 for 1/125. */
  exposureTime?: number;
  fNumber?: number;
  iso?: number;
  /** Millimetres. */
  focalLength?: number;
  orientation?: number;
  pixelWidth?: number;
  pixelHeight?: number;
  software?: string;
  artist?: string;
  copyright?: string;
  gps?: GpsInfo;
};

export type ImageKind = 'jpeg' | 'png' | 'webp' | 'heic' | 'gif' | 'unknown';

/** Sniffs the container format from the first bytes of a file. */
export function detectImageKind(b: Uint8Array): ImageKind {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === 'PNG') return 'png';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  if (b.length >= 6 && ascii(b, 0, 4) === 'GIF8') return 'gif';
  if (b.length >= 12 && ascii(b, 4, 4) === 'ftyp') {
    const brand = ascii(b, 8, 4);
    if (/^(heic|heix|heim|heis|hevc|hevx|mif1|msf1|avif)$/.test(brand)) return 'heic';
  }
  return 'unknown';
}

/** Parses EXIF from JPEG bytes (the first ~256 KB is enough). Returns `{}` if none. */
export function parseJpegExif(bytes: Uint8Array): ExifInfo {
  try {
    const tiff = findExifSegment(bytes);
    return tiff ? parseTiff(bytes, tiff.start, tiff.end) : {};
  } catch {
    return {};
  }
}

/** Fields that reveal something about the photo, its owner or device (not orientation/size). */
export function sensitiveFields(info: ExifInfo): string[] {
  const out: string[] = [];
  if (info.gps) out.push('Location');
  if (info.make || info.model || info.lensModel) out.push('Camera');
  if (info.dateTimeOriginal) out.push('Date taken');
  if (info.exposureTime || info.fNumber || info.iso || info.focalLength) {
    out.push('Capture settings');
  }
  if (info.software) out.push('Software');
  if (info.artist || info.copyright) out.push('Author');
  return out;
}

// --- Stripping ----------------------------------------------------------

/**
 * APPn segments kept by `stripJpegMetadata`: APP0 (JFIF header), APP2 (ICC colour profile)
 * and APP14 (Adobe colour transform) change how the pixels look; the rest is metadata.
 */
const KEEP_APP = new Set([0xe0, 0xe2, 0xee]);

/**
 * Removes the metadata from JPEG bytes without re-encoding (lossless, same pixels): every
 * APP1 (EXIF, XMP), APP3–APP13 (IPTC…), APP15 and comment segment. The image data is copied
 * as is. When the photo was stored sideways (EXIF orientation 2–8), a minimal EXIF block
 * with only that orientation is written back, so it still displays upright.
 *
 * Returns null when the bytes aren't a JPEG this parser can walk (the caller re-encodes).
 */
export function stripJpegMetadata(b: Uint8Array): Uint8Array | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const orientation = parseJpegExif(b).orientation;
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  if (orientation && orientation >= 2 && orientation <= 8) {
    parts.push(orientationSegment(orientation));
  }
  let p = 2;
  let sawScan = false;
  while (p + 2 <= b.length) {
    if (b[p] !== 0xff) return null;
    const marker = b[p + 1];
    if (marker === 0xff) {
      p++; // fill byte
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xd9) {
      parts.push(b.subarray(p, p + 2));
      p += 2;
      continue;
    }
    if (p + 4 > b.length) return null;
    const len = (b[p + 2] << 8) | b[p + 3];
    if (len < 2 || p + 2 + len > b.length) return null;
    if (marker === 0xda) {
      // Start of scan: the rest (entropy-coded data, later scans, EOI) is copied as is.
      parts.push(b.subarray(p));
      sawScan = true;
      break;
    }
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const drop = marker === 0xfe || (isApp && !KEEP_APP.has(marker));
    if (!drop) parts.push(b.subarray(p, p + 2 + len));
    p += 2 + len;
  }
  if (!sawScan) return null;
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let o = 0;
  for (const part of parts) {
    out.set(part, o);
    o += part.length;
  }
  return out;
}

/** An APP1 "Exif" segment holding only IFD0 with one Orientation tag (big-endian TIFF). */
function orientationSegment(orientation: number): Uint8Array {
  const tiff = [
    ...[0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08], // "MM", 42, IFD0 at offset 8
    ...[0x00, 0x01], // 1 entry
    ...[0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01], // Orientation, SHORT, count 1
    ...[0x00, orientation, 0x00, 0x00], // the value, left-aligned
    ...[0x00, 0x00, 0x00, 0x00], // no next IFD
  ];
  const data = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff]; // "Exif\0\0"
  const len = data.length + 2;
  return new Uint8Array([0xff, 0xe1, len >> 8, len & 0xff, ...data]);
}

// --- JPEG ---------------------------------------------------------------

function findExifSegment(b: Uint8Array): { start: number; end: number } | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let p = 2;
  while (p + 4 <= b.length) {
    if (b[p] !== 0xff) return null;
    const marker = b[p + 1];
    if (marker === 0xff) {
      p++; // fill byte
      continue;
    }
    // Standalone markers without a length field.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      p += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return null; // image data starts / end
    const len = (b[p + 2] << 8) | b[p + 3];
    if (len < 2) return null;
    const dataStart = p + 4;
    const segEnd = Math.min(p + 2 + len, b.length);
    if (marker === 0xe1 && segEnd - dataStart >= 14 && ascii(b, dataStart, 6) === 'Exif\0\0') {
      return { start: dataStart + 6, end: segEnd };
    }
    p += 2 + len;
  }
  return null;
}

// --- TIFF ---------------------------------------------------------------

type Entry = { tag: number; type: number; count: number; valueOffset: number };

const TYPE_SIZE: Record<number, number> = {
  1: 1, // BYTE
  2: 1, // ASCII
  3: 2, // SHORT
  4: 4, // LONG
  5: 8, // RATIONAL
  6: 1, // SBYTE
  7: 1, // UNDEFINED
  8: 2, // SSHORT
  9: 4, // SLONG
  10: 8, // SRATIONAL
};

const MAX_ENTRIES = 512;

function parseTiff(b: Uint8Array, start: number, end: number): ExifInfo {
  const order = ascii(b, start, 2);
  if (order !== 'II' && order !== 'MM') return {};
  const le = order === 'II';
  const view = new DataView(b.buffer, b.byteOffset + start, end - start);
  const size = view.byteLength;

  const u16 = (o: number) => (o + 2 <= size ? view.getUint16(o, le) : NaN);
  const u32 = (o: number) => (o + 4 <= size ? view.getUint32(o, le) : NaN);
  const i32 = (o: number) => (o + 4 <= size ? view.getInt32(o, le) : NaN);

  if (u16(2) !== 42) return {};

  const readIfd = (offset: number): Map<number, Entry> => {
    const entries = new Map<number, Entry>();
    const n = u16(offset);
    if (!Number.isFinite(n) || n > MAX_ENTRIES) return entries;
    for (let i = 0; i < n; i++) {
      const e = offset + 2 + i * 12;
      if (e + 12 > size) break;
      const type = u16(e + 2);
      const count = u32(e + 4);
      const bytes = (TYPE_SIZE[type] ?? 0) * count;
      if (!bytes) continue;
      const valueOffset = bytes <= 4 ? e + 8 : u32(e + 8);
      if (!(valueOffset + bytes <= size)) continue;
      entries.set(u16(e), { tag: u16(e), type, count, valueOffset });
    }
    return entries;
  };

  const str = (ifd: Map<number, Entry>, tag: number): string | undefined => {
    const e = ifd.get(tag);
    if (!e || (e.type !== 2 && e.type !== 7 && e.type !== 1)) return undefined;
    let s = '';
    for (let i = 0; i < e.count; i++) {
      const c = view.getUint8(e.valueOffset + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    s = s.trim();
    return s || undefined;
  };

  const num = (ifd: Map<number, Entry>, tag: number, index = 0): number | undefined => {
    const e = ifd.get(tag);
    if (!e || index >= e.count) return undefined;
    const o = e.valueOffset + index * TYPE_SIZE[e.type];
    let v: number;
    switch (e.type) {
      case 1:
      case 7:
        v = view.getUint8(o);
        break;
      case 3:
        v = u16(o);
        break;
      case 4:
        v = u32(o);
        break;
      case 9:
        v = i32(o);
        break;
      case 5:
        v = u32(o) / u32(o + 4);
        break;
      case 10:
        v = i32(o) / i32(o + 4);
        break;
      default:
        return undefined;
    }
    return Number.isFinite(v) ? v : undefined;
  };

  const ifd0 = readIfd(u32(4));
  const exifPtr = num(ifd0, 0x8769);
  const gpsPtr = num(ifd0, 0x8825);
  const exif = exifPtr ? readIfd(exifPtr) : new Map<number, Entry>();
  const gpsIfd = gpsPtr ? readIfd(gpsPtr) : new Map<number, Entry>();

  const info: ExifInfo = {
    make: str(ifd0, 0x010f),
    model: str(ifd0, 0x0110),
    orientation: num(ifd0, 0x0112),
    software: str(ifd0, 0x0131),
    artist: str(ifd0, 0x013b),
    copyright: str(ifd0, 0x8298),
    lensModel: str(exif, 0xa434),
    dateTimeOriginal: str(exif, 0x9003) ?? str(ifd0, 0x0132),
    offsetTimeOriginal: str(exif, 0x9011),
    exposureTime: positive(num(exif, 0x829a)),
    fNumber: positive(num(exif, 0x829d)),
    iso: positive(num(exif, 0x8827)),
    focalLength: positive(num(exif, 0x920a)),
    pixelWidth: positive(num(exif, 0xa002)),
    pixelHeight: positive(num(exif, 0xa003)),
    gps: readGps(gpsIfd, str, num),
  };

  // Drop undefined keys so callers can rely on `Object.keys`.
  for (const k of Object.keys(info) as (keyof ExifInfo)[]) {
    if (info[k] === undefined) delete info[k];
  }
  return info;
}

function readGps(
  ifd: Map<number, Entry>,
  str: (ifd: Map<number, Entry>, tag: number) => string | undefined,
  num: (ifd: Map<number, Entry>, tag: number, index?: number) => number | undefined,
): GpsInfo | undefined {
  const dms = (tag: number) => {
    const d = num(ifd, tag, 0);
    const m = num(ifd, tag, 1) ?? 0;
    const s = num(ifd, tag, 2) ?? 0;
    return d === undefined ? undefined : d + m / 60 + s / 3600;
  };
  let lat = dms(2);
  let lng = dms(4);
  if (lat === undefined || lng === undefined) return undefined;
  if (str(ifd, 1)?.toUpperCase().startsWith('S')) lat = -lat;
  if (str(ifd, 3)?.toUpperCase().startsWith('W')) lng = -lng;
  // Some cameras write an all-zero GPS block when they had no fix.
  if ((lat === 0 && lng === 0) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;

  const gps: GpsInfo = { latitude: lat, longitude: lng };
  const alt = num(ifd, 6);
  if (alt !== undefined) gps.altitude = num(ifd, 5) === 1 ? -alt : alt;
  return gps;
}

function positive(v: number | undefined): number | undefined {
  return v !== undefined && v > 0 ? v : undefined;
}

function ascii(b: Uint8Array, start: number, len: number): string {
  let s = '';
  for (let i = start; i < start + len && i < b.length; i++) s += String.fromCharCode(b[i]);
  return s;
}

import * as DocumentPicker from 'expo-document-picker';
import { File, FileMode } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import type { PickedImage } from '@/core/media';
import {
  detectImageKind,
  parseJpegExif,
  type ExifInfo,
  type ImageKind,
} from '@everything/media/image/exif';

/** EXIF lives near the start of a JPEG; never read whole multi-MB photos. */
const HEAD_BYTES = 256 * 1024;

export type MetaPhoto = PickedImage & {
  /** EXIF as returned by the gallery picker — a fallback for formats we don't parse (HEIC). */
  pickerExif?: Record<string, unknown> | null;
};

export type PhotoInfo = {
  kind: ImageKind;
  exif: ExifInfo;
  /** True when `exif` came from our own JPEG parser (most reliable). */
  parsed: boolean;
};

let seq = 0;
const nextId = () => `im-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Gallery picker that also returns EXIF and (iOS) the original file, not a re-encoded copy. */
export async function pickGalleryPhotos(): Promise<MetaPhoto[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    orderedSelection: true,
    selectionLimit: 0,
    quality: 1,
    exif: true,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
  });
  if (result.canceled) return [];
  return result.assets.map((a, i) => ({
    id: nextId(),
    uri: a.uri,
    name: a.fileName ?? `photo-${i + 1}.jpg`,
    size: a.fileSize ?? 0,
    width: a.width,
    height: a.height,
    mimeType: a.mimeType ?? 'image/jpeg',
    pickerExif: a.exif,
  }));
}

/** Image files from the system file browser (keeps the file byte-for-byte). */
export async function pickPhotoFiles(): Promise<MetaPhoto[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/*',
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (result.canceled) return [];
  return result.assets.map((a) => ({
    id: nextId(),
    uri: a.uri,
    name: a.name,
    size: a.size ?? 0,
    width: 0,
    height: 0,
    mimeType: a.mimeType ?? 'image/jpeg',
  }));
}

/** Reads the first bytes of a local file. Returns an empty array if unreadable. */
export function readHead(uri: string): Uint8Array {
  try {
    const handle = new File(uri).open(FileMode.ReadOnly);
    try {
      return handle.readBytesSync(HEAD_BYTES);
    } finally {
      handle.close();
    }
  } catch {
    try {
      return new File(uri).bytesSync().subarray(0, HEAD_BYTES);
    } catch {
      return new Uint8Array(0);
    }
  }
}

/** Format + metadata for a photo; never throws. */
export function readPhotoInfo(photo: MetaPhoto): PhotoInfo {
  const head = readHead(photo.uri);
  const kind = detectImageKind(head);
  if (kind === 'jpeg') {
    const exif = parseJpegExif(head);
    // Android may hand the picker a copy with GPS redacted; the picker's own EXIF
    // can still fill in fields our parser couldn't see.
    return { kind, exif: { ...fromPickerExif(photo.pickerExif), ...exif }, parsed: true };
  }
  return { kind, exif: fromPickerExif(photo.pickerExif), parsed: false };
}

// --- Picker EXIF (iOS nests by dictionary, Android is flat) -------------

function fromPickerExif(raw?: Record<string, unknown> | null): ExifInfo {
  if (!raw || typeof raw !== 'object') return {};
  const tiff = (raw['{TIFF}'] ?? {}) as Record<string, unknown>;
  const ex = (raw['{Exif}'] ?? {}) as Record<string, unknown>;
  const gps = (raw['{GPS}'] ?? {}) as Record<string, unknown>;
  const pick = (...vals: unknown[]) => vals.find((v) => v !== undefined && v !== null && v !== '');
  const s = (...vals: unknown[]) => {
    const v = pick(...vals);
    return typeof v === 'string' ? v.trim() || undefined : undefined;
  };
  const n = (...vals: unknown[]) => {
    let v = pick(...vals);
    if (Array.isArray(v)) v = v[0];
    const num = typeof v === 'number' ? v : typeof v === 'string' ? parseRational(v) : NaN;
    return Number.isFinite(num) && num > 0 ? num : undefined;
  };

  const info: ExifInfo = {
    make: s(tiff.Make, raw.Make),
    model: s(tiff.Model, raw.Model),
    software: s(tiff.Software, raw.Software),
    artist: s(tiff.Artist, raw.Artist),
    copyright: s(tiff.Copyright, raw.Copyright),
    orientation: n(raw.Orientation, tiff.Orientation),
    lensModel: s(ex.LensModel, raw.LensModel),
    dateTimeOriginal: s(ex.DateTimeOriginal, raw.DateTimeOriginal),
    offsetTimeOriginal: s(ex.OffsetTimeOriginal, raw.OffsetTimeOriginal),
    exposureTime: n(ex.ExposureTime, raw.ExposureTime),
    fNumber: n(ex.FNumber, raw.FNumber),
    iso: n(ex.ISOSpeedRatings, raw.ISOSpeedRatings, raw.PhotographicSensitivity),
    focalLength: n(ex.FocalLength, raw.FocalLength),
    pixelWidth: n(ex.PixelXDimension, raw.PixelXDimension),
    pixelHeight: n(ex.PixelYDimension, raw.PixelYDimension),
  };

  const lat = coord(pick(gps.Latitude, raw.GPSLatitude));
  const lng = coord(pick(gps.Longitude, raw.GPSLongitude));
  if (lat !== undefined && lng !== undefined && !(lat === 0 && lng === 0)) {
    const latRef = s(gps.LatitudeRef, raw.GPSLatitudeRef);
    const lngRef = s(gps.LongitudeRef, raw.GPSLongitudeRef);
    info.gps = {
      latitude: latRef?.toUpperCase().startsWith('S') ? -Math.abs(lat) : lat,
      longitude: lngRef?.toUpperCase().startsWith('W') ? -Math.abs(lng) : lng,
    };
    const alt = coord(pick(gps.Altitude, raw.GPSAltitude));
    if (alt !== undefined) info.gps.altitude = alt;
  }

  for (const k of Object.keys(info) as (keyof ExifInfo)[]) {
    if (info[k] === undefined) delete info[k];
  }
  return info;
}

/** "1/125" → 0.008, "2.8" → 2.8 */
function parseRational(v: string): number {
  const [a, b] = v.split('/');
  return b === undefined ? Number(a) : Number(a) / Number(b);
}

/** Decimal number, or an Android "33/1,51/1,5442/100" DMS string. */
function coord(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const parts = v.split(',').map(parseRational);
  if (parts.some((p) => !Number.isFinite(p))) return undefined;
  const [d = 0, m = 0, sec = 0] = parts;
  return d + m / 60 + sec / 3600;
}

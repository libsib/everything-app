/** Pure glue for the metadata tool: read a photo's EXIF, and pick how to clean it. */
import type { ImageFormat } from '@everything/media/image/convert';
import {
  detectImageKind,
  parseJpegExif,
  type ExifInfo,
  type ImageKind,
} from '@everything/media/image/exif';

/** EXIF lives near the start of a JPEG; never read whole multi-MB photos for it. */
export const HEAD_BYTES = 256 * 1024;

export type PhotoInfo = { kind: ImageKind; exif: ExifInfo };

/** Format and metadata from the first bytes of a file. Never throws. */
export function photoInfo(head: Uint8Array): PhotoInfo {
  const kind = detectImageKind(head);
  return { kind, exif: kind === 'jpeg' ? parseJpegExif(head) : {} };
}

export const KIND_LABEL: Record<ImageKind, string> = {
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
  heic: 'HEIC',
  gif: 'GIF',
  unknown: 'Image',
};

/**
 * How a photo is cleaned. JPEG: the metadata segments are cut out of the bytes (lossless,
 * pixels untouched). PNG/WebP are redrawn in the same format (the encoder writes no metadata);
 * anything else becomes a JPEG, as in the app.
 */
export type CleanMethod = { kind: 'strip' } | { kind: 'reencode'; format: ImageFormat };

export function cleanMethod(kind: ImageKind): CleanMethod {
  if (kind === 'jpeg') return { kind: 'strip' };
  if (kind === 'png' || kind === 'webp') return { kind: 'reencode', format: kind };
  return { kind: 'reencode', format: 'jpeg' };
}

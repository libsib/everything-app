/**
 * Turns extracted images into downloadable items (names and labels from `@everything/pdf/images`).
 * Imports the naming subpath only, so the page chunk doesn't pull in pdf-lib (the worker does).
 */
import type { ExtractedFormat, ExtractedImage } from '@everything/pdf/images';
import { extractedImageName, FORMAT_INFO, isSmallImage } from '@everything/pdf/images/naming';
import { buildStoredZip } from '@everything/zip';

import { baseName } from '../../../lib/pdfFiles';

export type ImageItem = {
  id: string;
  pages: number[];
  width: number;
  height: number;
  format: ExtractedFormat;
  cmyk: boolean;
  small: boolean;
  /** File name for downloads and inside the zip, e.g. "report-p3-2.jpg". */
  name: string;
  blob: Blob;
  bytes: Uint8Array;
};

export function toItems(pdfName: string, images: readonly ExtractedImage[]): ImageItem[] {
  const base = baseName(pdfName);
  return images.map((img, i) => ({
    id: img.id,
    pages: img.pages,
    width: img.width,
    height: img.height,
    format: img.format,
    cmyk: img.cmyk,
    small: isSmallImage(img),
    name: extractedImageName(base, img, i + 1),
    blob: new Blob([img.bytes as Uint8Array<ArrayBuffer>], { type: FORMAT_INFO[img.format].mime }),
    bytes: img.bytes,
  }));
}

/** "Page 3" or "Pages 3, 5, 9" or "Pages 1, 2, 3 +4". */
export function pagesLabel(pages: readonly number[]): string {
  if (pages.length === 1) return `Page ${pages[0]}`;
  const shown = pages.slice(0, 3).join(', ');
  return `Pages ${shown}${pages.length > 3 ? ` +${pages.length - 3}` : ''}`;
}

/** A zip of the items (stored, not deflated: images are already compressed). */
export function zipItems(items: readonly ImageItem[]): Blob {
  const zip = buildStoredZip(items.map((i) => ({ name: i.name, bytes: i.bytes })));
  return new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

export const formatLabel = (format: ExtractedFormat) => FORMAT_INFO[format].label;

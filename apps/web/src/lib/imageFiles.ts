/**
 * Small, dependency-free helpers the image tools share on the page and in workers
 * (no codec, no zip here, so page chunks stay small).
 */
import { formatBytes, percentSaved } from '@everything/shared';

/** Picker filter for the image tools. HEIC often has no MIME type on desktop, hence the extensions. */
export const IMAGE_ACCEPT = 'image/*,.heic,.heif';

/** One file an image tool hands back for download. */
export type ImageOutput = { name: string; blob: Blob; width?: number; height?: number };

/** The outputs of a batch, plus a stored zip of them when there are several. */
export type ImageOutputs = { files: ImageOutput[]; zip?: ImageOutput };

export function isHeicName(name: string): boolean {
  return /\.(heic|heif)$/i.test(name);
}

/** True for HEIC/HEIF photos (by MIME type or extension), which most browsers can't decode. */
export function isHeicFile(file: { name: string; type: string }): boolean {
  return /^image\/hei[cf]/i.test(file.type) || isHeicName(file.name);
}

/** "IMG_1.HEIC" → "IMG_1". Names without an extension are kept. */
export function stem(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

/** "4.0 MB → 900 KB (78% smaller)"; the percentage only when it actually shrank. */
export function sizeChange(before: number, after: number): string {
  const pct = before > 0 ? percentSaved(before, after) : 0;
  return `${formatBytes(before)} → ${formatBytes(after)}${pct > 0 ? ` (${pct}% smaller)` : ''}`;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

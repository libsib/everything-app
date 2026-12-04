/**
 * How extracted images are labelled and named, shared by the apps so the files a user gets
 * are named the same on every platform.
 */
import type { ExtractedFormat } from './extract';

/** Images smaller than this on either side (icons, rules, bullets) are hidden by default. */
export const SMALL_IMAGE_PX = 64;

export const FORMAT_INFO: Record<ExtractedFormat, { ext: string; label: string; mime: string }> = {
  jpeg: { ext: 'jpg', label: 'JPEG', mime: 'image/jpeg' },
  png: { ext: 'png', label: 'PNG', mime: 'image/png' },
  jp2: { ext: 'jp2', label: 'JPEG 2000', mime: 'image/jp2' },
};

/** True for icon-sized images (under `SMALL_IMAGE_PX` on either side). */
export function isSmallImage(image: { width: number; height: number }): boolean {
  return image.width < SMALL_IMAGE_PX || image.height < SMALL_IMAGE_PX;
}

/**
 * File name for the `n`-th (1-based) exported image of a PDF called `pdfBaseName`, e.g.
 * "report-p3-2.jpg": the first page the image is on, then its position in the export.
 */
export function extractedImageName(
  pdfBaseName: string,
  image: { pages: readonly number[]; format: ExtractedFormat },
  n: number,
): string {
  return `${pdfBaseName}-p${image.pages[0] ?? 1}-${n}.${FORMAT_INFO[image.format].ext}`;
}

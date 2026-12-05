/**
 * PDF → images glue (no DOM, no pdf.js, so bun can test it): which pages, in what order,
 * with which name and render settings. The page renderer is injected (pdf.js on the page).
 */
import {
  PAGE_IMAGE_MIME,
  pageImageName,
  resolutionOption,
  sortedPages,
  type PageImageFormat,
  type PageResolution,
} from '@everything/pdf/page-images';
import { buildStoredZip, dedupeNames, ZIP_MIME } from '@everything/zip';

export type PageImage = { name: string; blob: Blob; page: number };

export type ExportSettings = { resolution: PageResolution; format: PageImageFormat };

export type RenderPage = (
  index: number,
  options: { maxWidth: number; mime: 'image/jpeg' | 'image/png'; quality?: number },
) => Promise<Blob>;

/**
 * Renders the selected pages one at a time, in page order (only one full-size canvas
 * exists at any moment). `onProgress` gets done/total after each page. Stops with the
 * signal's AbortError when it is aborted between pages.
 */
export async function exportPages(
  pdfBaseName: string,
  selected: Iterable<number>,
  pageCount: number,
  { resolution, format }: ExportSettings,
  render: RenderPage,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<PageImage[]> {
  const pages = sortedPages(selected, pageCount);
  if (pages.length === 0) throw new Error('Select at least one page.');
  const res = resolutionOption(resolution);
  const mime = PAGE_IMAGE_MIME[format] as 'image/jpeg' | 'image/png';
  const out: PageImage[] = [];
  onProgress?.(0, pages.length);
  for (const page of pages) {
    signal?.throwIfAborted();
    const blob = await render(page, {
      maxWidth: res.maxWidth,
      mime,
      quality: format === 'jpeg' ? res.quality / 100 : undefined,
    });
    out.push({ name: pageImageName(pdfBaseName, page, format), blob, page });
    onProgress?.(out.length, pages.length);
  }
  return out;
}

/** "report" → "report-pages.zip". */
export const zipName = (pdfBaseName: string) => `${pdfBaseName || 'document'}-pages.zip`;

/** All images in one stored zip (JPEG/PNG are already compressed). */
export async function zipPageImages(images: readonly PageImage[]): Promise<Blob> {
  const names = dedupeNames(images.map((i) => i.name));
  const entries = await Promise.all(
    images.map(async (img, i) => ({
      name: names[i],
      bytes: new Uint8Array(await img.blob.arrayBuffer()),
    })),
  );
  return new Blob([buildStoredZip(entries) as Uint8Array<ArrayBuffer>], { type: ZIP_MIME });
}

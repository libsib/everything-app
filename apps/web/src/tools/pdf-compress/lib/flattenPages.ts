/**
 * Renders every page of a PDF to JPEGs in the browser (using pdf.js) so a worker can pack
 * them back into a compressed PDF at each page's displayed point size.
 */
import type { RasterizedPageInput } from '@everything/pdf/compress/presets';

import { closePreview, openPreview, pageSize, renderPageImage } from '../../../components/pdf';

export async function renderPdfPages(
  file: Blob,
  options: {
    maxWidth: number;
    quality: number;
    password?: string;
    signal?: AbortSignal;
    onProgress?: (fraction: number) => void;
  },
): Promise<RasterizedPageInput[]> {
  const preview = await openPreview(file, options.password);
  const pages: RasterizedPageInput[] = [];
  try {
    for (let i = 0; i < preview.numPages; i++) {
      const { width, height } = await pageSize(preview, i);
      const blob = await renderPageImage(preview, i, {
        maxWidth: options.maxWidth,
        mime: 'image/jpeg',
        quality: options.quality,
        signal: options.signal,
      });
      pages.push({
        widthPt: width,
        heightPt: height,
        jpeg: new Uint8Array(await blob.arrayBuffer()),
      });
      options.onProgress?.((i + 1) / preview.numPages);
    }
    return pages;
  } finally {
    closePreview(preview);
  }
}

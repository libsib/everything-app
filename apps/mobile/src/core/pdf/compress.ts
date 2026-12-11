/**
 * Device-side PDF compression helpers shared by `pdf-compress` and `compress-target`:
 * image re-encoding via `expo-image-manipulator`, full structural/image optimization via
 * `@everything/pdf`, and page rasterization ("Flatten pages") via `react-native-pdf-thumbnail`.
 */
import { File, Paths } from 'expo-file-system';
import {
  appendRasterizedPage,
  compressPdfImages,
  displayedPageSize,
  loadPdfBytes,
  PDFDocument,
  savePdfBytes,
  type CompressStats,
  type Level,
  type RasterLevel,
  type ReencodeJpeg,
} from '@everything/pdf';

import { deleteFile, toJpeg } from '../media';
import { renderPdfPage } from './thumbnails';

let tempSeq = 0;

/** Round-trips a JPEG or PNG through a cache file for `expo-image-manipulator`. */
export const reencodePdfImage: ReencodeJpeg = async (original, { format = 'jpeg', ...options }) => {
  const ext = format === 'png' ? 'png' : 'jpg';
  const temp = new File(Paths.cache, `pdfimg-${Date.now().toString(36)}-${tempSeq++}.${ext}`);
  let jpegUri: string | null = null;
  try {
    await temp.write(original);
    const jpeg = await toJpeg(temp.uri, options);
    jpegUri = jpeg.uri;
    const bytes = await new File(jpeg.uri).bytes();
    return { bytes, width: jpeg.width, height: jpeg.height };
  } finally {
    deleteFile(temp.uri);
    if (jpegUri) deleteFile(jpegUri);
  }
};

/** Loads PDF from `uri`, runs universal image + structural optimization, and returns saved bytes. */
export async function optimizePdfFile(
  uri: string,
  level: Level,
  onProgress: (fraction: number) => void,
): Promise<{ bytes: Uint8Array; stats: CompressStats }> {
  const raw = await new File(uri).bytes();
  const doc = await loadPdfBytes(raw);
  const stats = await compressPdfImages(doc, level, reencodePdfImage, onProgress);
  const bytes = await savePdfBytes(doc);
  return { bytes, stats };
}

/**
 * Rebuilds a PDF by rendering every page to a compressed JPEG (`react-native-pdf-thumbnail`)
 * at each page's displayed point size.
 */
export async function flattenPdfFile(
  uri: string,
  raster: RasterLevel,
  onProgress: (fraction: number) => void,
  shouldCancel?: () => boolean,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const raw = await new File(uri).bytes();
  const srcDoc = await loadPdfBytes(raw);
  const pageSizes = srcDoc.getPages().map(displayedPageSize);
  const outDoc = await PDFDocument.create();
  const quality = Math.round(raster.quality * 100);

  for (const [i, size] of pageSizes.entries()) {
    if (shouldCancel?.()) throw new Error('Compression cancelled');
    const rendered = await renderPdfPage(uri, i, { maxWidth: raster.maxWidth, quality });
    try {
      const jpeg = await new File(rendered.uri).bytes();
      await appendRasterizedPage(outDoc, { ...size, jpeg });
    } finally {
      deleteFile(rendered.uri);
    }
    onProgress((i + 1) / Math.max(1, pageSizes.length));
  }

  const bytes = await savePdfBytes(outDoc);
  return { bytes, pageCount: pageSizes.length };
}

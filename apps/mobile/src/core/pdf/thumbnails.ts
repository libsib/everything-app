/** The only file that touches react-native-pdf-thumbnail. */
import PdfThumbnail from 'react-native-pdf-thumbnail';

export type PdfThumb = { uri: string; width: number; height: number };

/** Renders small previews of every page. Returns [] if rendering fails. */
export async function renderThumbnails(
  pdfUri: string,
  options: { quality?: number; maxWidth?: number } = { quality: 60, maxWidth: 240 },
): Promise<PdfThumb[]> {
  try {
    return await PdfThumbnail.generateAllPages(pdfUri, {
      quality: options.quality ?? 60,
      maxWidth: options.maxWidth ?? 240,
    });
  } catch {
    return [];
  }
}

/** Renders a single 0-based page of a PDF to a JPEG image. */
export async function renderPdfPage(
  pdfUri: string,
  pageIndex: number,
  options: { quality?: number; maxWidth?: number },
): Promise<PdfThumb> {
  return PdfThumbnail.generate(pdfUri, pageIndex, {
    quality: options.quality ?? 90,
    maxWidth: options.maxWidth ?? 1600,
  });
}

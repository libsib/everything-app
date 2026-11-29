/** The only file that touches react-native-pdf-thumbnail. */
import PdfThumbnail from 'react-native-pdf-thumbnail';

export type Thumb = { uri: string; width: number; height: number };

/** Renders small previews of every page. Returns [] if rendering fails. */
export async function renderThumbnails(pdfUri: string): Promise<Thumb[]> {
  try {
    return await PdfThumbnail.generateAllPages(pdfUri, { quality: 60, maxWidth: 240 });
  } catch {
    return [];
  }
}

/**
 * Device side of image extraction: load the PDF, write each extracted image to the
 * output cache, then save to the gallery or pack a zip.
 */
import { File } from 'expo-file-system';
import {
  extractedImageName,
  extractImages,
  isSmallImage,
  type ExtractedFormat,
  type ExtractSummary,
} from '@everything/pdf/images';

import {
  baseName,
  deleteFile,
  saveImageToGallery,
  writeOutput,
  writeZip,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import { loadPdf } from '@/core/pdf';

export { FORMAT_INFO, SMALL_IMAGE_PX } from '@everything/pdf/images';

export type ImageItem = {
  id: string;
  pages: number[];
  width: number;
  height: number;
  format: ExtractedFormat;
  cmyk: boolean;
  small: boolean;
  /** Clean name used inside the zip, e.g. "report-p3-2.jpg". */
  entryName: string;
  file: OutputFile;
};

export type ScanResult = { items: ImageItem[]; summary: ExtractSummary };

export async function scanPdf(
  file: PickedFile,
  password: string | undefined,
  onProgress: (fraction: number) => void,
): Promise<ScanResult> {
  const doc = await loadPdf(file.uri, password === undefined ? {} : { password });
  const base = baseName(file.name);
  const items: ImageItem[] = [];
  try {
    const summary = await extractImages(doc, {
      onProgress,
      onImage: async (img) => {
        const entryName = extractedImageName(base, img, items.length + 1);
        const out = await writeOutput(entryName, img.bytes);
        items.push({
          id: img.id,
          pages: img.pages,
          width: img.width,
          height: img.height,
          format: img.format,
          cmyk: img.cmyk,
          small: isSmallImage(img),
          entryName,
          file: out,
        });
      },
    });
    return { items, summary };
  } catch (e) {
    deleteImageFiles(items);
    throw e;
  }
}

/** Best-effort removal of a scan's temp files. */
export function deleteImageFiles(items: readonly ImageItem[]): void {
  for (const item of items) deleteFile(item.file.uri);
}

export type GallerySaveResult = { saved: number; skippedJp2: number; denied: boolean };

/** Saves JPEG/PNG items to the gallery. JPEG 2000 is skipped: Android galleries can't show it. */
export async function saveItemsToGallery(items: readonly ImageItem[]): Promise<GallerySaveResult> {
  const result: GallerySaveResult = { saved: 0, skippedJp2: 0, denied: false };
  for (const item of items) {
    if (item.format === 'jp2') {
      result.skippedJp2++;
      continue;
    }
    if (!(await saveImageToGallery(item.file.uri))) {
      result.denied = true;
      break;
    }
    result.saved++;
  }
  return result;
}

export async function zipItems(pdfName: string, items: readonly ImageItem[]): Promise<OutputFile> {
  const entries = [];
  for (const item of items) {
    entries.push({ name: item.entryName, bytes: await new File(item.file.uri).bytes() });
  }
  return writeZip(`${baseName(pdfName)}-images`, entries);
}

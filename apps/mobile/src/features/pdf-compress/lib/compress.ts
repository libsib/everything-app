/**
 * Device side of PDF compression: the JPEG re-encode (expo-image-manipulator via `toJpeg`)
 * and file IO. Which images to touch and how they're swapped in is in '@everything/pdf'.
 */
import { File, Paths } from 'expo-file-system';
import {
  compressPdfImages,
  type CompressStats,
  type Level,
  type ReencodeJpeg,
} from '@everything/pdf';

import { baseName, deleteFile, toJpeg, type OutputFile, type PickedFile } from '@/core/media';
import { loadPdf, savePdf } from '@/core/pdf';

export type { CompressStats } from '@everything/pdf';
export type CompressResult = { output: OutputFile | null; stats: CompressStats };

let tempSeq = 0;

/** Round-trips the JPEG through a cache file, since the image manipulator works on uris. */
const reencodeJpeg: ReencodeJpeg = async (original, options) => {
  const temp = new File(Paths.cache, `pdfimg-${Date.now().toString(36)}-${tempSeq++}.jpg`);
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

export async function compressPdf(
  file: PickedFile,
  level: Level,
  onProgress: (fraction: number) => void,
): Promise<CompressResult> {
  const doc = await loadPdf(file.uri);
  const stats = await compressPdfImages(doc, level, reencodeJpeg, onProgress);
  if (stats.recompressed === 0) return { output: null, stats };

  const output = await savePdf(doc, `${baseName(file.name)}-compressed.pdf`);
  if (output.size >= file.size) {
    deleteFile(output.uri);
    return { output: null, stats };
  }
  return { output, stats };
}

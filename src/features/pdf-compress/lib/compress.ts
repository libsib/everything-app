/**
 * Shrinks a PDF by re-encoding the JPEG photos inside it.
 *
 * How: walk every object in the file, find image streams stored as JPEG
 * (/Filter /DCTDecode), decode → downscale → re-encode each one, and swap the
 * bytes in place (same object reference, so every page using it gets the new one).
 *
 * Deliberately skipped (left untouched, never corrupted):
 *  - non-JPEG images (Flate/JBIG2/JPX…), image masks, CMYK images, images with /Decode
 *  - images that don't get at least 10% smaller
 * Text and vector content are never touched, so text-only PDFs barely shrink.
 */
import { File, Paths } from 'expo-file-system';

import { baseName, deleteFile, toJpeg, type OutputFile, type PickedFile } from '@/core/media';
import {
  imageFilters,
  isCmykImage,
  isImageStream,
  loadPdf,
  PDFName,
  PDFNumber,
  PDFRawStream,
  savePdf,
} from '@/core/pdf';

import type { Level } from './presets';

const N = {
  Filter: PDFName.of('Filter'),
  DCTDecode: PDFName.of('DCTDecode'),
  Width: PDFName.of('Width'),
  Height: PDFName.of('Height'),
  ColorSpace: PDFName.of('ColorSpace'),
  BitsPerComponent: PDFName.of('BitsPerComponent'),
  DecodeParms: PDFName.of('DecodeParms'),
  Decode: PDFName.of('Decode'),
  ImageMask: PDFName.of('ImageMask'),
  DeviceRGB: PDFName.of('DeviceRGB'),
};

export type CompressStats = { images: number; recompressed: number };
export type CompressResult = { output: OutputFile | null; stats: CompressStats };

/** True if this stream is a plain JPEG image we can safely re-encode. */
function isSafeJpegImage(stream: PDFRawStream): boolean {
  const d = stream.dict;
  if (!isImageStream(stream)) return false;
  if (d.has(N.ImageMask) || d.has(N.Decode)) return false;

  const filters = imageFilters(d);
  if (filters.length !== 1 || filters[0] !== N.DCTDecode) return false;

  return !isCmykImage(d);
}

export async function compressPdf(
  file: PickedFile,
  level: Level,
  onProgress: (fraction: number) => void,
): Promise<CompressResult> {
  const doc = await loadPdf(file.uri);

  const candidates = doc.context
    .enumerateIndirectObjects()
    .filter(
      (entry): entry is [(typeof entry)[0], PDFRawStream] =>
        entry[1] instanceof PDFRawStream && isSafeJpegImage(entry[1]),
    );

  const stats: CompressStats = { images: candidates.length, recompressed: 0 };
  if (candidates.length === 0) return { output: null, stats };

  for (const [i, [, stream]] of candidates.entries()) {
    const temp = new File(Paths.cache, `pdfimg-${Date.now().toString(36)}-${i}.jpg`);
    let jpegUri: string | null = null;
    try {
      const width = stream.dict.lookup(N.Width, PDFNumber).asNumber();
      const height = stream.dict.lookup(N.Height, PDFNumber).asNumber();
      const original = stream.getContents();

      await temp.write(original);
      const jpeg = await toJpeg(temp.uri, {
        width,
        height,
        maxEdge: level.maxEdge,
        quality: level.quality,
      });
      jpegUri = jpeg.uri;
      const smaller = await new File(jpeg.uri).bytes();

      if (smaller.length < original.length * 0.9) {
        stream.updateContents(smaller);
        stream.dict.set(N.Width, PDFNumber.of(jpeg.width));
        stream.dict.set(N.Height, PDFNumber.of(jpeg.height));
        stream.dict.set(N.ColorSpace, N.DeviceRGB);
        stream.dict.set(N.BitsPerComponent, PDFNumber.of(8));
        stream.dict.set(N.Filter, N.DCTDecode);
        stream.dict.delete(N.DecodeParms);
        stats.recompressed++;
      }
    } catch {
      // A JPEG the phone can't decode: leave that image as it was.
    } finally {
      deleteFile(temp.uri);
      if (jpegUri) deleteFile(jpegUri);
    }
    onProgress((i + 1) / candidates.length);
  }

  if (stats.recompressed === 0) return { output: null, stats };

  const output = await savePdf(doc, `${baseName(file.name)}-compressed.pdf`);
  if (output.size >= file.size) {
    deleteFile(output.uri);
    return { output: null, stats };
  }
  return { output, stats };
}

/**
 * Shrinks a PDF by re-encoding the JPEG photos inside it.
 *
 * How: walk every object in the file, find image streams stored as JPEG
 * (/Filter /DCTDecode), decode → downscale → re-encode each one, and swap the
 * bytes in place (same object reference, so every page using it gets the new one).
 * The decode/re-encode itself is platform-specific, so the caller passes it in.
 *
 * Deliberately skipped (left untouched, never corrupted):
 *  - non-JPEG images (Flate/JBIG2/JPX…), image masks, CMYK images, images with /Decode
 *  - images that don't get at least 10% smaller
 * Text and vector content are never touched, so text-only PDFs barely shrink.
 */
import { imageFilters, isCmykImage, isImageStream } from '../core/images';
import { PDFName, PDFNumber, PDFRawStream, type PDFDocument } from '../core/pdfLib';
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

/**
 * Decodes a JPEG, scales it so its long edge is at most `maxEdge`, and re-encodes it as an
 * RGB JPEG at `quality` (0..1). `width`/`height` are the image's size from the PDF.
 * Throw to leave that image as it was.
 */
export type ReencodeJpeg = (
  jpeg: Uint8Array,
  options: { width: number; height: number; maxEdge: number; quality: number },
) => Promise<{ bytes: Uint8Array; width: number; height: number }>;

/** True if this stream is a plain JPEG image we can safely re-encode. */
function isSafeJpegImage(stream: PDFRawStream): boolean {
  const d = stream.dict;
  if (!isImageStream(stream)) return false;
  if (d.has(N.ImageMask) || d.has(N.Decode)) return false;

  const filters = imageFilters(d);
  if (filters.length !== 1 || filters[0] !== N.DCTDecode) return false;

  return !isCmykImage(d);
}

/**
 * Re-encodes the document's JPEG images in place. Save the document only when
 * `recompressed > 0`, and keep the result only if it's smaller than the original file.
 */
export async function compressPdfImages(
  doc: PDFDocument,
  level: Level,
  reencode: ReencodeJpeg,
  onProgress: (fraction: number) => void,
): Promise<CompressStats> {
  const candidates = doc.context
    .enumerateIndirectObjects()
    .filter(
      (entry): entry is [(typeof entry)[0], PDFRawStream] =>
        entry[1] instanceof PDFRawStream && isSafeJpegImage(entry[1]),
    );

  const stats: CompressStats = { images: candidates.length, recompressed: 0 };

  for (const [i, [, stream]] of candidates.entries()) {
    try {
      const width = stream.dict.lookup(N.Width, PDFNumber).asNumber();
      const height = stream.dict.lookup(N.Height, PDFNumber).asNumber();
      const original = stream.getContents();

      const jpeg = await reencode(original, {
        width,
        height,
        maxEdge: level.maxEdge,
        quality: level.quality,
      });
      const smaller = jpeg.bytes;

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
      // A JPEG the platform can't decode: leave that image as it was.
    }
    onProgress((i + 1) / candidates.length);
  }

  return stats;
}

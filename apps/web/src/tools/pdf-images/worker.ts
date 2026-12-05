/// Pulls the embedded images out of a PDF with `@everything/pdf/images`.
import { extractImages, type ExtractedImage, type ExtractSummary } from '@everything/pdf/images';

import { openPdf, type NeedsPassword } from '../../lib/pdf';
import { needsPassword } from '../../lib/pdfFiles';
import { serveWorkerJob } from '../../lib/workerJob';

export type ExtractJob = { file: File; password?: string };
export type ExtractResult =
  NeedsPassword | { kind: 'done'; images: ExtractedImage[]; summary: ExtractSummary };

/** Copied JPEG bytes can be a view into the whole file; give each image its own buffer. */
const ownBuffer = (b: Uint8Array) =>
  b.byteOffset === 0 && b.byteLength === b.buffer.byteLength ? b : b.slice();

serveWorkerJob<ExtractJob, ExtractResult, number>(
  async ({ file, password }, progress) => {
    const doc = await openPdf(file, password);
    if (needsPassword(doc)) return doc;
    const images: ExtractedImage[] = [];
    const summary = await extractImages(doc, {
      onImage: (image) => void images.push({ ...image, bytes: ownBuffer(image.bytes) }),
      onProgress: progress,
    });
    return { kind: 'done', images, summary };
  },
  // Hand the image bytes to the page without copying them.
  (result) =>
    result.kind === 'done'
      ? [...new Set(result.images.map((i) => i.bytes.buffer as ArrayBuffer))]
      : [],
);

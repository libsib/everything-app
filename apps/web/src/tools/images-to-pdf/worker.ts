/// Converts each image to a JPEG with the browser's codec and lays out one page per image.
import { PDFDocument, savePdfBytes } from '@everything/pdf';
import {
  addImagePage,
  IMAGE_JPEG_QUALITY,
  IMAGE_MAX_EDGE_PX,
  type Margin,
  type PageSize,
} from '@everything/pdf/images-to-pdf';

import { encodeJpeg } from '../../lib/canvasJpeg';
import { pdfBlob } from '../../lib/pdfJob';
import { serveWorkerJob } from '../../lib/workerJob';

export type ImagesJob = { images: File[]; pageSize: PageSize; margin: Margin };
export type ImagesResult = { blob: Blob; pages: number };

serveWorkerJob<ImagesJob, ImagesResult, number>(async ({ images, pageSize, margin }, progress) => {
  const doc = await PDFDocument.create();
  for (const [i, image] of images.entries()) {
    // One image at a time keeps memory flat even for long scans.
    let jpeg;
    try {
      jpeg = await encodeJpeg(image, {
        maxEdge: IMAGE_MAX_EDGE_PX,
        quality: IMAGE_JPEG_QUALITY,
        orientation: 'from-image',
      });
    } catch {
      throw new Error(
        `Couldn’t read “${image.name}”. This browser may not open that image format (HEIC photos often need Safari or converting first).`,
      );
    }
    await addImagePage(doc, jpeg.bytes, { pageSize, margin });
    progress((i + 1) / images.length);
  }
  return { blob: pdfBlob(await savePdfBytes(doc)), pages: images.length };
});

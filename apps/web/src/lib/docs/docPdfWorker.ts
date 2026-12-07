/// Document (Word, EPUB, Markdown/HTML/text, comic) → PDF, off the page's thread.
import { baseNameOf, readDocument, type DocKind, type Resource } from '@everything/docs';
import { docToPdf, type PageSize, type TextSize } from '@everything/docs/to-pdf';
import { savePdfBytes } from '@everything/pdf';

import { encodeJpeg } from '../canvasJpeg';
import { pdfBlob } from '../pdf';
import { serveWorkerJob } from '../workerJob';
import { docErrorMessage, fileBytes, READ_FAILED } from './errors';

export type DocPdfJob = { file: File; kind: DocKind; pageSize: PageSize; textSize: TextSize };
export type DocPdfResult = {
  blob: Blob;
  name: string;
  pages: number;
  replaced: number;
  skippedImages: number;
};
/** 0..1 while laying out pages; null while reading the file. */
export type DocPdfProgress = number | null;

/** WebP, GIF, BMP… → JPEG with the browser's codec; null (skip the image) if it can't. */
async function convertImage(res: Resource): Promise<Uint8Array | null> {
  try {
    const source = new Blob([res.bytes as Uint8Array<ArrayBuffer>], { type: res.mime });
    const jpeg = await encodeJpeg(source, { maxEdge: 3000, quality: 0.85, orientation: 'none' });
    return jpeg.bytes;
  } catch {
    return null;
  }
}

serveWorkerJob<DocPdfJob, DocPdfResult, DocPdfProgress>(
  async ({ file, kind, pageSize, textSize }, progress) => {
    progress(null);
    let doc;
    try {
      doc = readDocument(await fileBytes(file), kind, file.name);
    } catch (e) {
      throw new Error(docErrorMessage(e, READ_FAILED));
    }
    const out = await docToPdf(doc, { pageSize, textSize, convertImage, onProgress: progress });
    const blob = pdfBlob(await savePdfBytes(out.doc));
    return {
      blob,
      name: `${baseNameOf(file.name)}.pdf`,
      pages: out.pages,
      replaced: out.replaced,
      skippedImages: out.skippedImages,
    };
  },
);

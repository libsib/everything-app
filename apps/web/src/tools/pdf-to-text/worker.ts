/// Reads each page's text layer with `@everything/pdf/text`. No OCR on the web.
import { extractPageTextLayer } from '@everything/pdf/text';

import { isLocked, type PdfLocked } from '../../lib/pdfFiles';
import { openPdf } from '../../lib/pdfJob';
import { serveWorkerJob } from '../../lib/workerJob';

export type TextJob = { file: File; password?: string };
/** Sent once per page, with its text, so a cancelled run keeps what was read so far. */
export type PageProgress = { page: number; totalPages: number; text: string };
export type TextResult = PdfLocked | { kind: 'done'; pageCount: number };

serveWorkerJob<TextJob, TextResult, PageProgress>(async ({ file, password }, progress) => {
  const doc = await openPdf(file, password);
  if (isLocked(doc)) return doc;
  const totalPages = doc.getPageCount();
  for (let i = 0; i < totalPages; i++) {
    let text = '';
    try {
      text = extractPageTextLayer(doc.getPage(i));
    } catch {
      // A page we can't parse counts as a page without text.
    }
    progress({ page: i + 1, totalPages, text });
  }
  return { kind: 'done', pageCount: totalPages };
});

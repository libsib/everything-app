/// Spreadsheet (already read on the page's sheet worker) → PDF, off the page's thread.
import type { Workbook } from '@everything/docs/sheets';
import { sheetsToPdf, type SheetPdfOptions } from '@everything/docs/to-pdf';
import { savePdfBytes } from '@everything/pdf';

import { pdfBlob } from '../../lib/pdf';
import { serveWorkerJob } from '../../lib/workerJob';

export type SheetPdfJob = {
  book: Workbook;
  title: string;
  options: Omit<SheetPdfOptions, 'onProgress' | 'signal'>;
};
export type SheetPdfResult = { blob: Blob; pages: number; replaced: number };

serveWorkerJob<SheetPdfJob, SheetPdfResult, number>(async ({ book, title, options }, progress) => {
  const out = await sheetsToPdf(book, title, { ...options, onProgress: progress });
  return { blob: pdfBlob(await savePdfBytes(out.doc)), pages: out.pages, replaced: out.replaced };
});

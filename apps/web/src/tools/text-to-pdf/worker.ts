/// Lays text out on pages with the package's text-to-pdf module (off the page's thread).
import { savePdfBytes } from '@everything/pdf';
import {
  buildTextPdf,
  fileBaseName,
  type FontSize,
  type PageSize,
} from '@everything/pdf/text-to-pdf';

import { pdfBlob } from '../../lib/pdfJob';
import { serveWorkerJob } from '../../lib/workerJob';

export type TextJob = { text: string; title: string; pageSize: PageSize; fontSize: FontSize };
export type TextResult = { blob: Blob; name: string; pages: number; replaced: number };

serveWorkerJob<TextJob, TextResult>(async ({ text, ...options }) => {
  const { doc, pages, replaced } = await buildTextPdf(text, options);
  const blob = pdfBlob(await savePdfBytes(doc));
  return { blob, name: `${fileBaseName(options.title)}.pdf`, pages, replaced };
});

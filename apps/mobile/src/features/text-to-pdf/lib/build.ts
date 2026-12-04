import {
  buildTextPdf,
  fileBaseName,
  type FontSize,
  type PageSize,
} from '@everything/pdf/text-to-pdf';

import type { OutputFile } from '@/core/media';
import { savePdf } from '@/core/pdf';

export type TextPdfResult = { file: OutputFile; pages: number; replaced: number };

export async function textToPdf(
  text: string,
  options: { title: string; pageSize: PageSize; fontSize: FontSize },
): Promise<TextPdfResult> {
  const { doc, pages, replaced } = await buildTextPdf(text, options);
  const file = await savePdf(doc, `${fileBaseName(options.title)}.pdf`);
  return { file, pages, replaced };
}

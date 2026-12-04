import type { OutputFile } from '@/core/media';
import { PDFDocument, rgb, savePdf, StandardFonts } from '@/core/pdf';

import {
  fileBaseName,
  FOOTER_PT,
  layoutPages,
  MARGIN_PT,
  sanitize,
  type FontSize,
  type PageSize,
} from './layout';

export type TextPdfResult = { file: OutputFile; pages: number; replaced: number };

export async function textToPdf(
  text: string,
  { title, pageSize, fontSize }: { title: string; pageSize: PageSize; fontSize: FontSize },
): Promise<TextPdfResult> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Standard PDF fonts only cover WinAnsi (Latin); anything else becomes '?'.
  const supported = new Set(regular.getCharacterSet());
  const head = sanitize(title.replace(/\s+/g, ' ').trim(), supported);
  const body = sanitize(text, supported);

  const layout = layoutPages(body.text, head.text, { pageSize, fontSize }, (s, size, b) =>
    (b ? bold : regular).widthOfTextAtSize(s, size),
  );

  const total = layout.pages.length;
  const grey = rgb(0.45, 0.45, 0.45);
  for (const [i, lines] of layout.pages.entries()) {
    const page = doc.addPage([layout.width, layout.height]);
    for (const line of lines) {
      if (!line.text) continue;
      page.drawText(line.text, {
        x: line.x,
        y: line.y,
        size: line.size,
        font: line.bold ? bold : regular,
      });
    }
    const label = `${i + 1} / ${total}`;
    page.drawText(label, {
      x: (layout.width - regular.widthOfTextAtSize(label, FOOTER_PT)) / 2,
      y: MARGIN_PT / 2,
      size: FOOTER_PT,
      font: regular,
      color: grey,
    });
  }

  if (head.text) doc.setTitle(head.text);
  const file = await savePdf(doc, `${fileBaseName(title)}.pdf`);
  return { file, pages: total, replaced: head.replaced + body.replaced };
}

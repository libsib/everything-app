/** Spreadsheet → PDF: each sheet as a grid; wide sheets continue on further pages by columns. */
import type { PDFDocument } from '@everything/pdf';

import { columnName, type Workbook } from '../sheets';
import { columnWidths, drawTable } from './table';
import { BODY_PT, GREY, Writer, type Orientation, type PageSize, type TextSize } from './writer';

export type SheetPdfOptions = {
  pageSize: PageSize;
  orientation: Orientation;
  textSize: TextSize;
  /** Repeat the first row at the top of every page. */
  headerRow: boolean;
  /** Indexes of the sheets to include (all when left out). */
  sheets?: number[];
  /** Awaited, so callers on the UI thread can yield here to repaint. */
  onProgress?: (fraction: number) => void | Promise<void>;
  signal?: { aborted: boolean };
};

export type SheetPdf = { doc: PDFDocument; pages: number; replaced: number; sheets: number };

/** Splits columns into runs that fit `available` points, each at least one column. */
export function groupColumns(widths: readonly number[], available: number): number[][] {
  const groups: number[][] = [];
  let cur: number[] = [];
  let used = 0;
  widths.forEach((cw, i) => {
    if (cur.length && used + cw > available) {
      groups.push(cur);
      cur = [];
      used = 0;
    }
    cur.push(i);
    used += cw;
  });
  if (cur.length) groups.push(cur);
  return groups;
}

export async function sheetsToPdf(
  book: Workbook,
  title: string,
  opts: SheetPdfOptions,
): Promise<SheetPdf> {
  const w = await Writer.create(opts.pageSize, opts.orientation);
  // Grids read best a bit smaller than body text.
  const size = BODY_PT[opts.textSize] * 0.8;
  const picked = (opts.sheets ?? book.sheets.map((_, i) => i)).filter((i) => book.sheets[i]);
  const multi = picked.length > 1;

  for (const [n, index] of picked.entries()) {
    if (opts.signal?.aborted) throw new Error('Cancelled');
    const sheet = book.sheets[index];
    if (n > 0) w.newPage();
    w.bookmark(sheet.name);
    if (multi || sheet.name) {
      const hs = size * 1.6;
      for (const line of w.wrap([{ text: sheet.name }], hs, w.contentWidth, { bold: true })) {
        w.drawLine(line, w.left, hs, hs * 1.3);
      }
      w.y -= size * 0.6;
    }
    if (!sheet.rows.length) {
      for (const line of w.wrap(
        [{ text: 'This sheet is empty.', italic: true }],
        size,
        w.contentWidth,
      )) {
        w.drawLine(line, w.left, size, size * 1.4, GREY);
      }
      continue;
    }

    // Columns keep their natural width (up to a cap); too many for one page → column groups.
    const widths = columnWidths(w, sheet.rows, size, w.contentWidth, {
      max: Math.min(260, w.contentWidth),
      fit: false,
      boldFirstRow: opts.headerRow,
    });
    const groups = groupColumns(widths, w.contentWidth);
    for (const [g, cols] of groups.entries()) {
      if (g > 0) {
        w.newPage();
        const label = `${sheet.name}: columns ${columnName(cols[0])}–${columnName(cols[cols.length - 1])}`;
        for (const line of w.wrap([{ text: label, italic: true }], size, w.contentWidth)) {
          w.drawLine(line, w.left, size, size * 1.5, GREY);
        }
      }
      drawTable(
        w,
        sheet.rows.map((r) => cols.map((c) => r[c] ?? '')),
        {
          size,
          header: opts.headerRow,
          repeatHeader: opts.headerRow,
          widths: cols.map((c) => widths[c]),
          maxLines: 8,
        },
      );
    }
    if (sheet.truncated) {
      w.gap(size);
      for (const line of w.wrap(
        [{ text: 'This sheet was too large; only the first part is included.', italic: true }],
        size,
        w.contentWidth,
      )) {
        w.ensure(size * 1.4);
        w.drawLine(line, w.left, size, size * 1.4, GREY);
      }
    }
    await opts.onProgress?.((n + 1) / picked.length);
  }

  const doc = w.finish(title);
  return { doc, pages: doc.getPageCount(), replaced: w.replaced, sheets: picked.length };
}

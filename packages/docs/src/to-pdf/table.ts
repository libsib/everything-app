import { rgb, type PDFFont } from '@everything/pdf';

import { LIGHT, RULE, type Line, type Writer } from './writer';

const PAD = 3.5;

export type TableOptions = {
  size: number;
  header: boolean;
  /** Draw the header row again at the top of each new page. */
  repeatHeader?: boolean;
  /** Column widths in points; worked out from the content when left out. */
  widths?: number[];
  /** Most lines one cell may take (long cells end in "…"). */
  maxLines?: number;
  x?: number;
};

/** Natural column widths: the widest cell (single line), clamped, scaled to fit `available`. */
export function columnWidths(
  w: Writer,
  rows: readonly string[][],
  size: number,
  available: number,
  { min = 28, max = 220, fit = true, boldFirstRow = false } = {},
): number[] {
  const cols = Math.max(0, ...rows.map((r) => r.length));
  const widths: number[] = new Array<number>(cols).fill(min);
  // Sampling keeps this fast on 20 000-row sheets; the first rows usually set the shape.
  const sample = rows.length > 400 ? [...rows.slice(0, 300), ...rows.slice(-100)] : rows;
  for (const [n, r] of sample.entries()) {
    const font = boldFirstRow && n === 0 ? w.fonts.bold : w.fonts.regular;
    r.forEach((cell, i) => {
      if (!cell) return;
      const text = w.clean(cell.length > 80 ? cell.slice(0, 80) : cell);
      const width = font.widthOfTextAtSize(text, size) + 2 * PAD + 1;
      if (width > widths[i]) widths[i] = Math.min(max, width);
    });
  }
  const total = widths.reduce((a, b) => a + b, 0);
  if (fit && total > available) {
    const scale = available / total;
    return widths.map((x) => x * scale);
  }
  return widths;
}

function cellLines(
  w: Writer,
  text: string,
  size: number,
  width: number,
  maxLines: number,
  font: PDFFont,
): Line[] {
  if (!text) return [];
  const lines = w.wrap([{ text }], size, Math.max(4, width - 2 * PAD), {
    bold: font === w.fonts.bold,
  });
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[kept.length - 1].pieces[kept[kept.length - 1].pieces.length - 1];
  if (last) last.text = `${last.text.slice(0, -2)}...`;
  return kept;
}

/** Draws `rows` as a bordered grid, breaking across pages between rows. */
export function drawTable(w: Writer, rows: readonly string[][], opts: TableOptions): void {
  if (!rows.length) return;
  const size = opts.size;
  const leading = size * 1.25;
  const x0 = opts.x ?? w.left;
  const widths = opts.widths ?? columnWidths(w, rows, size, w.contentWidth - (x0 - w.left));
  const maxPageLines = Math.max(1, Math.floor((w.height - 2 * w.bottom - 2 * PAD) / leading) - 2);
  const maxLines = Math.min(opts.maxLines ?? 200, maxPageLines);

  const drawRow = (row: readonly string[], isHeader: boolean) => {
    const font = isHeader ? w.fonts.bold : w.fonts.regular;
    const cells = widths.map((cw, i) => cellLines(w, row[i] ?? '', size, cw, maxLines, font));
    const h = Math.max(1, ...cells.map((c) => c.length)) * leading + 2 * PAD;
    if (h > w.room && !w.atTop) {
      w.newPage();
      if (opts.repeatHeader && opts.header && !isHeader) drawRow(rows[0], true);
    }
    const top = w.y;
    let x = x0;
    for (const [i, cw] of widths.entries()) {
      w.page.drawRectangle({
        x,
        y: top - h,
        width: cw,
        height: h,
        borderColor: RULE,
        borderWidth: 0.5,
        color: isHeader ? LIGHT : undefined,
      });
      let ly = top - PAD;
      for (const line of cells[i]) {
        let cx = x + PAD;
        for (const p of line.pieces) {
          if (p.text) {
            w.page.drawText(p.text, {
              x: cx,
              y: ly - size,
              size: p.size,
              font: p.font,
              color: rgb(0, 0, 0),
            });
          }
          cx += p.width;
        }
        ly -= leading;
      }
      x += cw;
    }
    w.y = top - h;
  };

  rows.forEach((row, i) => drawRow(row, opts.header && i === 0));
}

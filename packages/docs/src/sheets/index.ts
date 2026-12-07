/**
 * Spreadsheets (xlsx, xls, ods, csv, tsv) → plain grids of display text, via SheetJS.
 * Cells show what Excel shows (formatted numbers and dates, formula results); styling,
 * charts and merged-cell layout are not kept.
 */
import { read, utils, type WorkBook } from 'xlsx';

import { DocError } from '../model';

export type Sheet = {
  name: string;
  rows: string[][];
  /** Columns in the widest row. */
  columns: number;
  /** True when rows or columns past the limits were left out. */
  truncated: boolean;
};

export type Workbook = { sheets: Sheet[] };

/** Past these a sheet is cut (a phone can't show, and a PDF can't sensibly hold, more). */
export const MAX_ROWS = 20_000;
export const MAX_COLUMNS = 200;

/** Excel's column letters: 0 → A, 25 → Z, 26 → AA. */
export function columnName(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Reads every sheet. Encrypted workbooks and unreadable files throw a DocError. */
export function readWorkbook(bytes: Uint8Array): Workbook {
  let wb: WorkBook;
  try {
    wb = read(bytes, { type: 'array', dense: true, cellHTML: false, cellStyles: false });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (/password|encrypt/i.test(msg)) {
      throw new DocError('This spreadsheet is password-protected and can’t be opened.');
    }
    throw new DocError('This doesn’t look like a spreadsheet file.');
  }
  const sheets: Sheet[] = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    const raw = utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: false,
    });
    let truncated = raw.length > MAX_ROWS;
    const rows: string[][] = [];
    let columns = 0;
    for (const r of raw.slice(0, MAX_ROWS)) {
      const cells = r.map((c) => (c == null ? '' : String(c)));
      // Trailing empty cells don't make a column.
      let end = cells.length;
      while (end > 0 && cells[end - 1].trim() === '') end--;
      if (end > MAX_COLUMNS) {
        truncated = true;
        end = MAX_COLUMNS;
      }
      rows.push(cells.slice(0, end));
      columns = Math.max(columns, end);
    }
    // Rows padded to the same width so renderers can index freely.
    for (const r of rows) while (r.length < columns) r.push('');
    sheets.push({ name, rows, columns, truncated });
  }
  if (!sheets.length) throw new DocError('This spreadsheet has no sheets.');
  return { sheets };
}

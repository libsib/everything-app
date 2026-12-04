import { PdfError } from './core/errors';
import { savePdfBytes } from './core/load';
import { PDFDocument } from './core/pdfLib';

export type SplitMode = 'keep' | 'remove' | 'each';

/** Builds a new PDF from the given 0-based page indices of `src`. */
export async function copyPagesToNewPdf(
  src: PDFDocument,
  indices: readonly number[],
): Promise<PDFDocument> {
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, [...indices]);
  pages.forEach((p) => out.addPage(p));
  return out;
}

/** The pages a `keep` / `remove` split produces. Throws if that would be none. */
export function splitIndices(
  src: PDFDocument,
  mode: Exclude<SplitMode, 'each'>,
  selected: ReadonlySet<number>,
): number[] {
  const all = src.getPageIndices();
  const indices =
    mode === 'keep' ? all.filter((i) => selected.has(i)) : all.filter((i) => !selected.has(i));
  if (indices.length === 0) {
    throw new PdfError(
      mode === 'keep' ? 'Select at least one page.' : 'You cannot remove every page.',
    );
  }
  return indices;
}

/**
 * One single-page PDF per page, named `<base>-page-<n>.pdf` with `n` zero-padded so the
 * files sort in page order. `onProgress` gets the fraction of pages done.
 */
export async function splitEachPage(
  src: PDFDocument,
  base: string,
  onProgress: (fraction: number) => void,
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const all = src.getPageIndices();
  const pad = String(all.length).length;
  const entries: { name: string; bytes: Uint8Array }[] = [];
  for (const i of all) {
    const out = await PDFDocument.create();
    const [page] = await out.copyPages(src, [i]);
    out.addPage(page);
    const num = String(i + 1).padStart(pad, '0');
    entries.push({ name: `${base}-page-${num}.pdf`, bytes: await savePdfBytes(out) });
    onProgress((i + 1) / all.length);
  }
  return entries;
}

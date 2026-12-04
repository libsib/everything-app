import { PdfError } from './core/errors';
import { PDFDocument } from './core/pdfLib';

/** One input of a merge. `load` is called lazily, so only one source is in memory at a time. */
export type PdfSource = { name: string; load: () => Promise<PDFDocument> };

/** Appends every page of each source, in order, into a new PDF. */
export async function mergePdfs(
  sources: readonly PdfSource[],
  onProgress: (done: number, total: number) => void,
): Promise<PDFDocument> {
  const out = await PDFDocument.create();
  for (const [i, source] of sources.entries()) {
    let src: PDFDocument;
    try {
      src = await source.load();
    } catch (e) {
      throw new PdfError(`${source.name}: ${e instanceof Error ? e.message : 'could not read'}`);
    }
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
    onProgress(i + 1, sources.length);
  }
  return out;
}

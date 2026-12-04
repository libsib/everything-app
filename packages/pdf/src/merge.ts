import type { OutputFile, PickedFile } from '@/core/media';
import { loadPdf, PDFDocument, PdfError, savePdf } from '@/core/pdf';

/** Appends every page of each file, in order, into a new PDF. */
export async function mergePdfs(
  files: readonly PickedFile[],
  onProgress: (done: number, total: number) => void,
): Promise<OutputFile> {
  const out = await PDFDocument.create();
  for (const [i, file] of files.entries()) {
    let src: PDFDocument;
    try {
      src = await loadPdf(file.uri);
    } catch (e) {
      throw new PdfError(`${file.name}: ${e instanceof Error ? e.message : 'could not read'}`);
    }
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
    onProgress(i + 1, files.length);
  }
  return savePdf(out, 'merged.pdf');
}

import { baseName, writeZip, type OutputFile, type PickedFile, type ZipEntry } from '@/core/media';
import { loadPdf, PDFDocument, PdfError, savePdf } from '@/core/pdf';

export type SplitMode = 'keep' | 'remove' | 'each';

/** Builds a new PDF from the given 0-based page indices of `src`. */
async function pagesToPdf(src: PDFDocument, indices: number[], name: string) {
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, indices);
  pages.forEach((p) => out.addPage(p));
  return savePdf(out, name);
}

export async function splitPdf(
  file: PickedFile,
  mode: SplitMode,
  selected: ReadonlySet<number>,
  onProgress: (fraction: number) => void,
): Promise<OutputFile[]> {
  const src = await loadPdf(file.uri);
  const all = src.getPageIndices();
  const base = baseName(file.name);

  if (mode === 'each') {
    if (all.length === 1) {
      const only = await pagesToPdf(src, all, `${base}-page-1.pdf`);
      onProgress(1);
      return [only];
    }
    // One .zip instead of a share button per page.
    const pad = String(all.length).length;
    const entries: ZipEntry[] = [];
    for (const i of all) {
      const out = await PDFDocument.create();
      const [page] = await out.copyPages(src, [i]);
      out.addPage(page);
      const num = String(i + 1).padStart(pad, '0');
      entries.push({
        name: `${base}-page-${num}.pdf`,
        bytes: await out.save({ useObjectStreams: true }),
      });
      onProgress(((i + 1) / all.length) * 0.95);
    }
    const zip = await writeZip(`${base}-pages.zip`, entries);
    onProgress(1);
    return [zip];
  }

  const indices =
    mode === 'keep' ? all.filter((i) => selected.has(i)) : all.filter((i) => !selected.has(i));
  if (indices.length === 0) {
    throw new PdfError(
      mode === 'keep' ? 'Select at least one page.' : 'You cannot remove every page.',
    );
  }
  const out = await pagesToPdf(
    src,
    indices,
    `${base}-${mode === 'keep' ? 'extract' : 'edited'}.pdf`,
  );
  onProgress(1);
  return [out];
}

export async function pageCount(uri: string): Promise<number> {
  return (await loadPdf(uri)).getPageCount();
}

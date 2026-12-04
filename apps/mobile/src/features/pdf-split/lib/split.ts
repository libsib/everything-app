import { copyPagesToNewPdf, splitEachPage, splitIndices, type SplitMode } from '@everything/pdf';

import { baseName, writeZip, type OutputFile, type PickedFile } from '@/core/media';
import { loadPdf, savePdf } from '@/core/pdf';

export type { SplitMode } from '@everything/pdf';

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
      const only = await savePdf(await copyPagesToNewPdf(src, all), `${base}-page-1.pdf`);
      onProgress(1);
      return [only];
    }
    // One .zip instead of a share button per page.
    const entries = await splitEachPage(src, base, (f) => onProgress(f * 0.95));
    const zip = await writeZip(`${base}-pages.zip`, entries);
    onProgress(1);
    return [zip];
  }

  const indices = splitIndices(src, mode, selected);
  const out = await savePdf(
    await copyPagesToNewPdf(src, indices),
    `${base}-${mode === 'keep' ? 'extract' : 'edited'}.pdf`,
  );
  onProgress(1);
  return [out];
}

export async function pageCount(uri: string): Promise<number> {
  return (await loadPdf(uri)).getPageCount();
}

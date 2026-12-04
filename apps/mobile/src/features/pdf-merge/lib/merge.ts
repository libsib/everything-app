import { mergePdfs as mergeDocuments } from '@everything/pdf';

import type { OutputFile, PickedFile } from '@/core/media';
import { loadPdf, savePdf } from '@/core/pdf';

/** Appends every page of each file, in order, into a new PDF. */
export async function mergePdfs(
  files: readonly PickedFile[],
  onProgress: (done: number, total: number) => void,
): Promise<OutputFile> {
  const out = await mergeDocuments(
    files.map((file) => ({ name: file.name, load: () => loadPdf(file.uri) })),
    onProgress,
  );
  return savePdf(out, 'merged.pdf');
}

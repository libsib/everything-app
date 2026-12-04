import { assertKeepsPages, organizePages } from '@everything/pdf';

import { baseName, type OutputFile, type PickedFile } from '@/core/media';
import { loadPdf, savePdf } from '@/core/pdf';

export { isReordered } from '@everything/pdf';

/**
 * Builds a new PDF whose pages are the source pages listed in `order` (0-based).
 * Reordering, duplicating and deleting are all expressed by that one list.
 */
export async function organizePdf(file: PickedFile, order: readonly number[]): Promise<OutputFile> {
  assertKeepsPages(order);
  const src = await loadPdf(file.uri);
  const out = await organizePages(src, order);
  return savePdf(out, `${baseName(file.name)}-organized.pdf`);
}

import { assertHasRotations, rotatePages, type PageRotations } from '@everything/pdf';

import { baseName, type OutputFile, type PickedFile } from '@/core/media';
import { loadPdf, savePdf } from '@/core/pdf';

/** Applies clockwise page rotation deltas (0/90/180/270) and saves a new PDF. */
export async function rotatePdf(file: PickedFile, rotations: PageRotations): Promise<OutputFile> {
  assertHasRotations(rotations);
  const doc = await loadPdf(file.uri);
  rotatePages(doc, rotations);
  return savePdf(doc, `${baseName(file.name)}-rotated.pdf`);
}

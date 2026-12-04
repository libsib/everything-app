import { drawSignature, type SignOptions } from '@everything/pdf/sign';

import { baseName, type OutputFile, type PickedFile } from '@/core/media';
import { loadPdf, savePdf } from '@/core/pdf';

export async function signPdf(file: PickedFile, options: SignOptions): Promise<OutputFile> {
  const doc = await loadPdf(file.uri);
  await drawSignature(doc, options);
  return savePdf(doc, `${baseName(file.name)}-signed.pdf`);
}

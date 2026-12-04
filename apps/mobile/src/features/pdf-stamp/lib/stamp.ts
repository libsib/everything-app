import { baseName, type OutputFile, type PickedFile } from '@/core/media';
import { loadPdf, savePdf } from '@/core/pdf';

import { drawPageNumbers, drawWatermark } from './draw';
import type { NumberOptions, WatermarkOptions } from './options';

export async function watermarkPdf(
  file: PickedFile,
  options: WatermarkOptions,
): Promise<OutputFile> {
  const doc = await loadPdf(file.uri);
  await drawWatermark(doc, options);
  return savePdf(doc, `${baseName(file.name)}-watermarked.pdf`);
}

export async function numberPdf(file: PickedFile, options: NumberOptions): Promise<OutputFile> {
  const doc = await loadPdf(file.uri);
  await drawPageNumbers(doc, options);
  return savePdf(doc, `${baseName(file.name)}-numbered.pdf`);
}

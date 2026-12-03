import {
  baseName,
  copyToOutput,
  deleteFile,
  IMAGE_MIME,
  transformImage,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import { PdfError, renderPdfPage } from '@/core/pdf';

export type PageResolution = 'standard' | 'high';
export type PageImageFormat = 'jpeg' | 'png';

export const RES_OPTIONS = [
  { value: 'standard', label: 'Standard', hint: '1200px', maxWidth: 1200, quality: 85 },
  { value: 'high', label: 'High', hint: '2400px', maxWidth: 2400, quality: 92 },
] as const;

export const FORMAT_OPTIONS = [
  { value: 'jpeg', label: 'JPEG', hint: 'Smaller files' },
  { value: 'png', label: 'PNG', hint: 'Max quality' },
] as const satisfies readonly { value: PageImageFormat; label: string; hint: string }[];

export async function exportPdfPages(
  file: PickedFile,
  indices: readonly number[],
  { resolution, format }: { resolution: PageResolution; format: PageImageFormat },
  onProgress: (fraction: number) => void,
): Promise<{ files: OutputFile[]; mimeType: string }> {
  if (indices.length === 0) {
    throw new PdfError('Select at least one page.');
  }

  const res = RES_OPTIONS.find((r) => r.value === resolution) ?? RES_OPTIONS[0];
  const base = baseName(file.name);
  const ext = format === 'png' ? '.png' : '.jpg';
  const sorted = [...indices].sort((a, b) => a - b);
  const files: OutputFile[] = [];

  for (const [i, pageIdx] of sorted.entries()) {
    // The renderer only outputs JPEG, so for PNG render at max quality to keep
    // JPEG artifacts out of the converted file (PNG here is not truly lossless).
    const rendered = await renderPdfPage(file.uri, pageIdx, {
      quality: format === 'png' ? 100 : res.quality,
      maxWidth: res.maxWidth,
    });
    let convertedUri: string | null = null;
    try {
      let sourceUri = rendered.uri;
      if (format === 'png') {
        const png = await transformImage(rendered.uri, { format: 'png', quality: 1 });
        convertedUri = png.uri;
        sourceUri = png.uri;
      }
      files.push(await copyToOutput(sourceUri, `${base}-page-${pageIdx + 1}${ext}`));
    } finally {
      deleteFile(rendered.uri);
      if (convertedUri) deleteFile(convertedUri);
    }
    onProgress((i + 1) / sorted.length);
  }

  return { files, mimeType: IMAGE_MIME[format] };
}

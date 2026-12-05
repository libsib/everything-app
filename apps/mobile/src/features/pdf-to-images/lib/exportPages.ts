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
import {
  FORMAT_OPTIONS,
  pageImageName,
  RES_OPTIONS,
  resolutionOption,
  type PageImageFormat,
  type PageResolution,
} from '@everything/pdf/page-images';

export { FORMAT_OPTIONS, RES_OPTIONS, type PageImageFormat, type PageResolution };

export async function exportPdfPages(
  file: PickedFile,
  indices: readonly number[],
  { resolution, format }: { resolution: PageResolution; format: PageImageFormat },
  onProgress: (fraction: number) => void,
): Promise<{ files: OutputFile[]; mimeType: string }> {
  if (indices.length === 0) {
    throw new PdfError('Select at least one page.');
  }

  const res = resolutionOption(resolution);
  const base = baseName(file.name);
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
      files.push(await copyToOutput(sourceUri, pageImageName(base, pageIdx, format)));
    } finally {
      deleteFile(rendered.uri);
      if (convertedUri) deleteFile(convertedUri);
    }
    onProgress((i + 1) / sorted.length);
  }

  return { files, mimeType: IMAGE_MIME[format] };
}

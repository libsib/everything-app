import {
  baseName,
  copyToOutput,
  deleteFile,
  IMAGE_MIME,
  transformImage,
  type ImageOutputFormat,
  type OutputFile,
  type PickedImage,
} from '@/core/media';
import {
  maxEdgePx,
  qualityValue,
  type MaxEdgeOption,
  type QualityOption,
} from '@everything/media/image/convert';

export type { ImageOutputFormat, MaxEdgeOption, QualityOption };
export { FORMAT_OPTIONS, MAX_EDGE_OPTIONS, QUALITY_OPTIONS } from '@everything/media/image/convert';

export type ConvertResult = {
  files: OutputFile[];
  mimeType: string;
  beforeBytes: number;
  afterBytes: number;
};

const EXT: Record<ImageOutputFormat, string> = { jpeg: '.jpg', png: '.png', webp: '.webp' };

export async function convertImages(
  images: readonly PickedImage[],
  {
    format,
    maxEdge,
    quality,
  }: { format: ImageOutputFormat; maxEdge: MaxEdgeOption; quality: QualityOption },
  onProgress: (fraction: number) => void,
): Promise<ConvertResult> {
  const px = maxEdgePx(maxEdge);
  const q = qualityValue(quality);
  const files: OutputFile[] = [];
  let beforeBytes = 0;
  let afterBytes = 0;

  for (const [i, img] of images.entries()) {
    beforeBytes += img.size;
    const res = await transformImage(img.uri, {
      width: img.width || undefined,
      height: img.height || undefined,
      maxEdge: px,
      format,
      quality: q,
    });
    try {
      const out = await copyToOutput(res.uri, `${baseName(img.name)}${EXT[format]}`);
      files.push(out);
      afterBytes += out.size;
    } finally {
      deleteFile(res.uri);
    }
    onProgress((i + 1) / images.length);
  }

  return { files, mimeType: IMAGE_MIME[format], beforeBytes, afterBytes };
}

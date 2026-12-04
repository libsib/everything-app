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

export type { ImageOutputFormat };
export type MaxEdgeOption = 'orig' | '2048' | '1080' | '720';
export type QualityOption = 'strong' | 'balanced' | 'high';

export const FORMAT_OPTIONS = [
  { value: 'jpeg', label: 'JPEG', hint: 'Smallest' },
  { value: 'webp', label: 'WebP', hint: 'Modern' },
  { value: 'png', label: 'PNG', hint: 'Lossless' },
] as const satisfies readonly { value: ImageOutputFormat; label: string; hint: string }[];

export const MAX_EDGE_OPTIONS: readonly { value: MaxEdgeOption; label: string; px?: number }[] = [
  { value: 'orig', label: 'Original' },
  { value: '2048', label: '2048px', px: 2048 },
  { value: '1080', label: '1080px', px: 1080 },
  { value: '720', label: '720px', px: 720 },
];

export const QUALITY_OPTIONS = [
  { value: 'strong', label: 'Strong', hint: '60%', q: 0.6 },
  { value: 'balanced', label: 'Balanced', hint: '80%', q: 0.8 },
  { value: 'high', label: 'High', hint: '92%', q: 0.92 },
] as const;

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
  const px = MAX_EDGE_OPTIONS.find((o) => o.value === maxEdge)?.px;
  const q = QUALITY_OPTIONS.find((o) => o.value === quality)?.q ?? 0.8;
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

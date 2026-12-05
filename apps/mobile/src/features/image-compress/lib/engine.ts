/**
 * Device side of Compress image: expo-image-manipulator encodes (via `transformImage`), the
 * options and the "no gain → keep the original" rule come from @everything/media.
 */
import { File } from 'expo-file-system';

import {
  copyToOutput,
  deleteFile,
  fileSize,
  IMAGE_MIME,
  transformImage,
  writeZip,
  type OutputFile,
  type PickedImage,
} from '@/core/media';
import {
  batchTotals,
  compressedName,
  compressFormat,
  compressOutcome,
  sourceFormat,
  type CompressFormat,
} from '@everything/media/image/compress';
import type { ImageFormat } from '@everything/media/image/convert';

export type CompressSettings = {
  /** Encoder quality 0..1. */
  quality: number;
  format: CompressFormat;
  /** Long-edge limit in px; undefined keeps the size. */
  maxEdge?: number;
};

/** expo-image-manipulator saves WebP on Android and iOS. */
const CAN_WEBP = true;

export type Encoded = {
  /** Temp file; the caller deletes it. */
  uri: string;
  width: number;
  height: number;
  size: number;
  format: ImageFormat;
  originalBytes: number;
  keptOriginal: boolean;
  savedPct: number;
};

function originalSize(img: PickedImage): number {
  if (img.size > 0) return img.size;
  try {
    return fileSize(img.uri);
  } catch {
    return 0;
  }
}

/** The output format for one picked image. */
export function outputFormat(img: PickedImage, choice: CompressFormat): ImageFormat {
  return compressFormat(choice, sourceFormat(img.name, img.mimeType), CAN_WEBP);
}

/** Re-encodes one image to a temp file (used for the live preview and the batch). */
export async function encodeImage(img: PickedImage, s: CompressSettings): Promise<Encoded> {
  const format = outputFormat(img, s.format);
  const res = await transformImage(img.uri, {
    width: img.width || undefined,
    height: img.height || undefined,
    maxEdge: s.maxEdge,
    format,
    quality: s.quality,
  });
  const originalBytes = originalSize(img);
  const outcome = compressOutcome(originalBytes, res.size);
  return {
    uri: res.uri,
    width: res.width,
    height: res.height,
    size: res.size,
    format,
    originalBytes,
    keptOriginal: outcome.keptOriginal,
    savedPct: outcome.savedPct,
  };
}

export type CompressedFile = {
  file: OutputFile;
  originalBytes: number;
  keptOriginal: boolean;
  savedPct: number;
  mimeType: string;
};

export type CompressResult = {
  items: CompressedFile[];
  files: OutputFile[];
  /** One MIME type when every output shares it, else image/*. */
  mimeType: string;
  before: number;
  after: number;
  savedPct: number;
};

const ORIGINAL_MIME: Record<ImageFormat, string> = IMAGE_MIME;

/**
 * Compresses each image in turn. When the re-encoded file isn't smaller, the original is
 * copied out unchanged instead (and flagged `keptOriginal`).
 */
export async function compressImages(
  images: readonly PickedImage[],
  s: CompressSettings,
  onProgress: (fraction: number) => void,
): Promise<CompressResult> {
  const items: CompressedFile[] = [];
  for (const [i, img] of images.entries()) {
    const enc = await encodeImage(img, s);
    try {
      if (enc.keptOriginal) {
        const src = sourceFormat(img.name, img.mimeType);
        const file = await copyToOutput(img.uri, img.name);
        items.push({
          file,
          originalBytes: enc.originalBytes,
          keptOriginal: true,
          savedPct: 0,
          mimeType: src === 'other' ? img.mimeType || 'image/*' : ORIGINAL_MIME[src],
        });
      } else {
        const file = await copyToOutput(enc.uri, compressedName(img.name, enc.format));
        items.push({
          file,
          originalBytes: enc.originalBytes,
          keptOriginal: false,
          savedPct: enc.savedPct,
          mimeType: IMAGE_MIME[enc.format],
        });
      }
    } finally {
      deleteFile(enc.uri);
    }
    onProgress((i + 1) / images.length);
  }
  const mimes = new Set(items.map((i) => i.mimeType));
  const totals = batchTotals(
    items.map((i) => ({ originalBytes: i.originalBytes, finalBytes: i.file.size })),
  );
  return {
    items,
    files: items.map((i) => i.file),
    mimeType: mimes.size === 1 ? items[0].mimeType : 'image/*',
    ...totals,
  };
}

/** Packs the outputs into one stored .zip, to share many photos at once. */
export async function zipOutputs(files: readonly OutputFile[]): Promise<OutputFile> {
  const entries = await Promise.all(
    files.map(async (f) => ({ name: f.name, bytes: await new File(f.uri).bytes() })),
  );
  return writeZip('compressed-images.zip', entries);
}

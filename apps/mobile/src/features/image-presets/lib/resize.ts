import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';

import {
  baseName,
  copyToOutput,
  deleteFile,
  fileSize,
  IMAGE_MIME,
  type OutputFile,
  type PickedImage,
} from '@/core/media';
import {
  DIMENSION_JPEG_QUALITY,
  kbToBytes,
  longEdgeResize,
  searchKbTarget,
  type KbEncoder,
} from '@everything/media/image/kb-target';
import {
  centeredCropRect,
  DIMENSION_PRESETS,
  type DimensionPreset,
  type DimensionPresetId,
} from '@everything/media/image/presets';

export type ResizeOptions =
  { mode: 'dimension'; presetId: DimensionPresetId } | { mode: 'kb'; targetKb: number };

export type ResizedItem = {
  file: OutputFile;
  width: number;
  height: number;
  originalSize: number;
  metTarget: boolean;
};

export type ResizeResult = {
  files: OutputFile[];
  items: ResizedItem[];
  mimeType: string;
  beforeBytes: number;
  afterBytes: number;
};

type TempCandidate = {
  uri: string;
  width: number;
  height: number;
  size: number;
};

function safeOriginalSize(img: PickedImage): number {
  if (img.size > 0) return img.size;
  try {
    return fileSize(img.uri);
  } catch {
    return 0;
  }
}

async function saveJpegTemp(image: ImageRef, quality: number): Promise<TempCandidate> {
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
  const size = fileSize(saved.uri);
  return { uri: saved.uri, width: saved.width, height: saved.height, size };
}

async function resizeToDimensionPreset(
  img: PickedImage,
  preset: DimensionPreset,
): Promise<ResizedItem> {
  const originalSize = safeOriginalSize(img);
  const decoded = await ImageManipulator.manipulate(img.uri).renderAsync();
  let transformed: ImageRef | null = null;
  let tempUri: string | null = null;

  try {
    let targetRef: ImageRef = decoded;
    if (preset.width && preset.height) {
      const crop = centeredCropRect(decoded.width, decoded.height, preset.width, preset.height);
      transformed = await ImageManipulator.manipulate(decoded)
        .crop(crop)
        .resize({ width: preset.width, height: preset.height })
        .renderAsync();
      targetRef = transformed;
    } else if (preset.maxEdge && Math.max(decoded.width, decoded.height) > preset.maxEdge) {
      transformed = await ImageManipulator.manipulate(decoded)
        .resize(longEdgeResize(decoded.width, decoded.height, preset.maxEdge))
        .renderAsync();
      targetRef = transformed;
    }

    const saved = await saveJpegTemp(targetRef, DIMENSION_JPEG_QUALITY);
    tempUri = saved.uri;
    const out = await copyToOutput(saved.uri, `${baseName(img.name)}-${preset.id}.jpg`);
    return {
      file: out,
      width: saved.width,
      height: saved.height,
      originalSize,
      metTarget: true,
    };
  } finally {
    if (tempUri) deleteFile(tempUri);
    transformed?.release();
    decoded.release();
  }
}

async function resizeToTargetKb(
  img: PickedImage,
  targetKb: number,
  onImageProgress: (fraction: number) => void,
): Promise<ResizedItem> {
  const originalSize = safeOriginalSize(img);
  const decoded = await ImageManipulator.manipulate(img.uri).renderAsync();
  const fullEdge = Math.max(decoded.width, decoded.height);
  // The search tries several qualities per edge: resize once per edge and reuse it.
  const working: { edge: number; ref: ImageRef | null } = { edge: 0, ref: null };

  const encoder: KbEncoder<TempCandidate> = {
    async encode(edge, quality) {
      if (edge >= fullEdge) return saveJpegTemp(decoded, quality);
      if (!working.ref || working.edge !== edge) {
        working.ref?.release();
        working.ref = null;
        working.ref = await ImageManipulator.manipulate(decoded)
          .resize(longEdgeResize(decoded.width, decoded.height, edge))
          .renderAsync();
        working.edge = edge;
      }
      return saveJpegTemp(working.ref, quality);
    },
    discard: (c) => deleteFile(c.uri),
  };

  let chosen: TempCandidate | null = null;
  try {
    const found = await searchKbTarget(fullEdge, kbToBytes(targetKb), encoder, onImageProgress);
    chosen = found.candidate;
    const tag = Math.round(targetKb);
    const out = await copyToOutput(chosen.uri, `${baseName(img.name)}-under-${tag}kb.jpg`);
    return {
      file: out,
      width: chosen.width,
      height: chosen.height,
      originalSize,
      metTarget: found.metTarget,
    };
  } finally {
    if (chosen) deleteFile(chosen.uri);
    working.ref?.release();
    decoded.release();
  }
}

export async function resizeImages(
  images: readonly PickedImage[],
  options: ResizeOptions,
  onProgress: (fraction: number) => void,
): Promise<ResizeResult> {
  if (!images.length) throw new Error('Choose at least one image first.');

  const preset =
    options.mode === 'dimension'
      ? DIMENSION_PRESETS.find((p) => p.id === options.presetId)
      : undefined;
  if (options.mode === 'dimension' && !preset) {
    throw new Error('Unknown dimension preset.');
  }
  if (options.mode === 'kb' && (!Number.isFinite(options.targetKb) || options.targetKb < 1)) {
    throw new Error('Enter a valid target size in KB (at least 1 KB).');
  }

  const items: ResizedItem[] = [];
  const files: OutputFile[] = [];
  let beforeBytes = 0;
  let afterBytes = 0;

  for (const [i, img] of images.entries()) {
    const item =
      options.mode === 'dimension'
        ? await resizeToDimensionPreset(img, preset!)
        : await resizeToTargetKb(img, options.targetKb, (f) => {
            onProgress((i + f) / images.length);
          });

    items.push(item);
    files.push(item.file);
    beforeBytes += item.originalSize;
    afterBytes += item.file.size;
    onProgress((i + 1) / images.length);
  }

  return { files, items, mimeType: IMAGE_MIME.jpeg, beforeBytes, afterBytes };
}

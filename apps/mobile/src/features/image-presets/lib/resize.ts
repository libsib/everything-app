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
  centeredCropRect,
  DIMENSION_PRESETS,
  type DimensionPreset,
  type DimensionPresetId,
} from './presets';

const MIN_JPEG_QUALITY = 0.08;
const MAX_JPEG_QUALITY = 0.95;
const DIMENSION_JPEG_QUALITY = 0.92;
const MIN_EDGE_PX = 48;
const EDGE_STEP_FACTOR = 0.72;
const BINARY_SEARCH_STEPS = 7;
const MAX_EDGE_STEPS = 14;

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

function replaceIfSmaller(current: TempCandidate | null, next: TempCandidate): TempCandidate {
  if (!current) return next;
  if (next.size < current.size) {
    deleteFile(current.uri);
    return next;
  }
  deleteFile(next.uri);
  return current;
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
        .resize(
          decoded.width >= decoded.height
            ? { width: preset.maxEdge, height: null }
            : { width: null, height: preset.maxEdge },
        )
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
  const targetBytes = Math.round(targetKb * 1024);
  const decoded = await ImageManipulator.manipulate(img.uri).renderAsync();

  let best: TempCandidate | null = null;
  let smallest: TempCandidate | null = null;
  let metTarget = false;

  try {
    let edge = Math.max(decoded.width, decoded.height);

    for (let step = 0; step < MAX_EDGE_STEPS; step++) {
      const needsResize = edge < Math.max(decoded.width, decoded.height);
      const working = needsResize
        ? await ImageManipulator.manipulate(decoded)
            .resize(
              decoded.width >= decoded.height
                ? { width: edge, height: null }
                : { width: null, height: edge },
            )
            .renderAsync()
        : decoded;

      try {
        if (step === 0) {
          const maxCand = await saveJpegTemp(working, MAX_JPEG_QUALITY);
          if (maxCand.size <= targetBytes) {
            best = maxCand;
            metTarget = true;
            break;
          }
          smallest = replaceIfSmaller(smallest, maxCand);
        }

        const minCand = await saveJpegTemp(working, MIN_JPEG_QUALITY);
        if (minCand.size > targetBytes) {
          smallest = replaceIfSmaller(smallest, minCand);
          if (edge <= MIN_EDGE_PX) break;
          const nextEdge = Math.max(MIN_EDGE_PX, Math.floor(edge * EDGE_STEP_FACTOR));
          if (nextEdge >= edge) break;
          edge = nextEdge;
          onImageProgress(Math.min(0.6, (step + 1) * 0.08));
          continue;
        }

        if (step > 0) {
          const maxCand = await saveJpegTemp(working, MAX_JPEG_QUALITY);
          if (maxCand.size <= targetBytes) {
            deleteFile(minCand.uri);
            best = maxCand;
            metTarget = true;
            break;
          }
          deleteFile(maxCand.uri);
        }

        best = minCand;
        let lo = MIN_JPEG_QUALITY;
        let hi = MAX_JPEG_QUALITY;

        for (let iter = 0; iter < BINARY_SEARCH_STEPS; iter++) {
          if (hi - lo < 0.015) break;
          const mid = Number(((lo + hi) / 2).toFixed(3));
          const midCand = await saveJpegTemp(working, mid);
          if (midCand.size <= targetBytes) {
            deleteFile(best.uri);
            best = midCand;
            lo = mid;
          } else {
            deleteFile(midCand.uri);
            hi = mid;
          }
          onImageProgress(0.6 + ((iter + 1) / BINARY_SEARCH_STEPS) * 0.38);
        }

        metTarget = true;
        break;
      } finally {
        if (working !== decoded) working.release();
      }
    }

    if (best && smallest && smallest.uri !== best.uri) {
      deleteFile(smallest.uri);
      smallest = null;
    }

    const chosen = best ?? smallest;
    if (!chosen) {
      throw new Error('Could not encode image');
    }

    const tag = Math.round(targetKb);
    const out = await copyToOutput(chosen.uri, `${baseName(img.name)}-under-${tag}kb.jpg`);
    return {
      file: out,
      width: chosen.width,
      height: chosen.height,
      originalSize,
      metTarget,
    };
  } finally {
    if (best) deleteFile(best.uri);
    if (smallest) deleteFile(smallest.uri);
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

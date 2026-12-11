import { getVideoMetaData, Video } from 'react-native-compressor';

import {
  baseName,
  copyToOutput,
  deleteFile,
  fileSize,
  IMAGE_MIME,
  toFileUri,
  transformImage,
  VIDEO_MIME,
  writeOutput,
  type OutputFile,
  type TransformImageResult,
} from '@/core/media';
import { flattenPdfFile, optimizePdfFile, PDF_MIME, RASTER_TARGET_PASSES } from '@/core/pdf';
import { PDF_TARGET_PASSES, type TargetKind } from '@everything/media/compress-target';

export type TargetCompressInput = {
  uri: string;
  name: string;
  size: number;
  kind: TargetKind;
};

export type TargetCompressResult = {
  output: OutputFile | null;
  mimeType: string;
  beforeBytes: number;
  afterBytes: number;
  targetBytes: number;
  hitTarget: boolean;
  note?: string;
};

export type TargetCompressJob = {
  result: Promise<TargetCompressResult>;
  cancel: () => void;
};

export class CancelledError extends Error {
  constructor() {
    super('Compression cancelled');
  }
}

type CancelSignal = {
  cancelled: boolean;
  onCancel?: () => void;
};

const IMAGE_MIN_QUALITY = 0.1;
const IMAGE_MAX_QUALITY = 0.92;
const IMAGE_EDGE_STEPS = [2048, 1600, 1280, 960, 720, 480, 320, 240] as const;
const IMAGE_BINARY_ITERS = 5;

const PDF_PASSES = PDF_TARGET_PASSES;

function checkCancelled(signal: CancelSignal): void {
  if (signal.cancelled) throw new CancelledError();
}

async function binarySearchImageQuality(
  uri: string,
  maxEdge: number | undefined,
  targetBytes: number,
  initialFit: TransformImageResult,
  signal: CancelSignal,
  onStep: (iter: number) => void,
): Promise<TransformImageResult> {
  let lo = IMAGE_MIN_QUALITY;
  let hi = IMAGE_MAX_QUALITY;
  let bestFit = initialFit;

  for (let i = 0; i < IMAGE_BINARY_ITERS; i++) {
    checkCancelled(signal);
    const mid = (lo + hi) / 2;
    const cand = await transformImage(uri, { maxEdge, format: 'jpeg', quality: mid });
    onStep(i + 1);
    if (cand.size <= targetBytes) {
      deleteFile(bestFit.uri);
      bestFit = cand;
      lo = mid;
    } else {
      deleteFile(cand.uri);
      hi = mid;
    }
  }

  return bestFit;
}

function pickSmaller(
  current: TransformImageResult | null,
  candidate: TransformImageResult,
): TransformImageResult {
  if (!current || candidate.size < current.size) {
    if (current) deleteFile(current.uri);
    return candidate;
  }
  deleteFile(candidate.uri);
  return current;
}

async function compressImageToTarget(
  input: TargetCompressInput,
  targetBytes: number,
  onProgress: (fraction: number) => void,
  signal: CancelSignal,
): Promise<TargetCompressResult> {
  let bestFit: TransformImageResult | null = null;
  let smallest: TransformImageResult | null = null;

  try {
    checkCancelled(signal);
    onProgress(0.05);
    const highOrig = await transformImage(input.uri, {
      format: 'jpeg',
      quality: IMAGE_MAX_QUALITY,
    });
    const origMaxEdge = Math.max(highOrig.width, highOrig.height);

    if (highOrig.size <= targetBytes) {
      bestFit = highOrig;
    } else {
      smallest = pickSmaller(smallest, highOrig);
      checkCancelled(signal);
      onProgress(0.15);

      const lowOrig = await transformImage(input.uri, {
        format: 'jpeg',
        quality: IMAGE_MIN_QUALITY,
      });

      if (lowOrig.size <= targetBytes) {
        bestFit = await binarySearchImageQuality(
          input.uri,
          undefined,
          targetBytes,
          lowOrig,
          signal,
          (iter) => onProgress(0.2 + (iter / IMAGE_BINARY_ITERS) * 0.7),
        );
      } else {
        smallest = pickSmaller(smallest, lowOrig);
        const edges = IMAGE_EDGE_STEPS.filter((edge) => origMaxEdge <= 0 || edge < origMaxEdge);

        for (const [idx, edge] of edges.entries()) {
          checkCancelled(signal);
          const stepBase = 0.2 + (idx / Math.max(edges.length, 1)) * 0.55;
          onProgress(stepBase);

          const lowEdge = await transformImage(input.uri, {
            maxEdge: edge,
            format: 'jpeg',
            quality: IMAGE_MIN_QUALITY,
          });

          if (lowEdge.size > targetBytes) {
            smallest = pickSmaller(smallest, lowEdge);
            continue;
          }

          checkCancelled(signal);
          const highEdge = await transformImage(input.uri, {
            maxEdge: edge,
            format: 'jpeg',
            quality: IMAGE_MAX_QUALITY,
          });

          if (highEdge.size <= targetBytes) {
            deleteFile(lowEdge.uri);
            bestFit = highEdge;
          } else {
            deleteFile(highEdge.uri);
            bestFit = await binarySearchImageQuality(
              input.uri,
              edge,
              targetBytes,
              lowEdge,
              signal,
              (iter) => onProgress(stepBase + (iter / IMAGE_BINARY_ITERS) * 0.25),
            );
          }
          break;
        }
      }
    }

    checkCancelled(signal);
    const winner = bestFit ?? smallest;
    if (!winner) throw new Error('Could not compress this image.');

    onProgress(0.95);
    const output = await copyToOutput(winner.uri, `${baseName(input.name)}.jpg`);
    onProgress(1);

    const hitTarget = output.size <= targetBytes;
    return {
      output,
      mimeType: IMAGE_MIME.jpeg,
      beforeBytes: input.size,
      afterBytes: output.size,
      targetBytes,
      hitTarget,
      note: hitTarget
        ? undefined
        : 'Scaled down to the minimum practical size, but the image remains above your target.',
    };
  } finally {
    if (bestFit) deleteFile(bestFit.uri);
    if (smallest) deleteFile(smallest.uri);
  }
}

async function compressPdfToTarget(
  input: TargetCompressInput,
  targetBytes: number,
  onProgress: (fraction: number) => void,
  signal: CancelSignal,
): Promise<TargetCompressResult> {
  let bestBytes: Uint8Array | null = null;
  let flattenedBest = false;

  for (const [passIdx, pass] of PDF_PASSES.entries()) {
    checkCancelled(signal);
    const { bytes, stats } = await optimizePdfFile(input.uri, pass, (f) =>
      onProgress(((passIdx + f) / PDF_PASSES.length) * 0.5),
    );
    checkCancelled(signal);

    if (!bestBytes || bytes.length < bestBytes.length) bestBytes = bytes;
    if (bytes.length <= targetBytes) {
      onProgress(1);
      const output = await writeOutput(`${baseName(input.name)}-compressed.pdf`, bytes);
      return {
        output,
        mimeType: PDF_MIME,
        beforeBytes: input.size,
        afterBytes: output.size,
        targetBytes,
        hitTarget: true,
      };
    }

    if (stats.images === 0) break;
  }

  // Fallback to page rasterization when structural + image optimization cannot reach targetBytes.
  for (const [passIdx, pass] of RASTER_TARGET_PASSES.entries()) {
    checkCancelled(signal);
    const { bytes } = await flattenPdfFile(
      input.uri,
      pass,
      (f) => onProgress(0.5 + ((passIdx + f) / RASTER_TARGET_PASSES.length) * 0.5),
      () => signal.cancelled,
    );
    checkCancelled(signal);

    if (!bestBytes || bytes.length < bestBytes.length) {
      bestBytes = bytes;
      flattenedBest = true;
    }
    if (bytes.length <= targetBytes) {
      onProgress(1);
      const output = await writeOutput(`${baseName(input.name)}-compressed.pdf`, bytes);
      return {
        output,
        mimeType: PDF_MIME,
        beforeBytes: input.size,
        afterBytes: output.size,
        targetBytes,
        hitTarget: true,
        note: 'Flattened pages as images to fit under your target size.',
      };
    }
  }

  onProgress(1);
  if (bestBytes && bestBytes.length < input.size) {
    const output = await writeOutput(`${baseName(input.name)}-compressed.pdf`, bestBytes);
    return {
      output,
      mimeType: PDF_MIME,
      beforeBytes: input.size,
      afterBytes: output.size,
      targetBytes,
      hitTarget: false,
      note: flattenedBest
        ? 'Flattened pages as images for maximum reduction, though the file stays above your target.'
        : 'Embedded images and streams were compressed as far as practical, but the PDF remains above your target.',
    };
  }

  return {
    output: null,
    mimeType: PDF_MIME,
    beforeBytes: input.size,
    afterBytes: input.size,
    targetBytes,
    hitTarget: false,
    note: 'Could not shrink this PDF further — content streams, fonts, or images keep it above your target.',
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function pickVideoMaxSize(videoBitrate: number, srcMaxEdge: number): number {
  let targetEdge: number;
  if (videoBitrate < 350_000) targetEdge = 480;
  else if (videoBitrate < 750_000) targetEdge = 640;
  else if (videoBitrate < 1_400_000) targetEdge = 854;
  else if (videoBitrate < 2_800_000) targetEdge = 1280;
  else targetEdge = 1920;
  return srcMaxEdge > 0 ? Math.min(targetEdge, srcMaxEdge) : targetEdge;
}

function runVideoPass(
  inputUri: string,
  maxSize: number,
  bitrate: number,
  onProgress: (fraction: number) => void,
  signal: CancelSignal,
): Promise<string> {
  checkCancelled(signal);
  let cancellationId: string | null = null;
  signal.onCancel = () => {
    if (cancellationId) Video.cancelCompression(cancellationId);
  };

  return Video.compress(
    inputUri,
    {
      compressionMethod: 'manual',
      maxSize,
      bitrate,
      preserveMetadata: false,
      getCancellationId: (id: string) => {
        cancellationId = id;
        if (signal.cancelled) Video.cancelCompression(id);
      },
    },
    onProgress,
  ).then(toFileUri);
}

async function compressVideoToTarget(
  input: TargetCompressInput,
  targetBytes: number,
  onProgress: (fraction: number) => void,
  signal: CancelSignal,
): Promise<TargetCompressResult> {
  const meta = await getVideoMetaData(input.uri);
  checkCancelled(signal);
  if (!Number.isFinite(meta.duration) || meta.duration <= 0) {
    throw new Error('Could not read video duration.');
  }

  const totalTargetBps = (targetBytes * 8 * 0.9) / meta.duration;
  const audioReserveBps = Math.min(128_000, Math.round(totalTargetBps * 0.25));
  const firstBitrate = clamp(Math.round(totalTargetBps - audioReserveBps), 100_000, 8_000_000);
  const srcMaxEdge = Math.max(meta.width || 0, meta.height || 0);
  const firstMaxSize = pickVideoMaxSize(firstBitrate, srcMaxEdge);

  let firstUri: string | null = null;
  let secondUri: string | null = null;

  try {
    firstUri = await runVideoPass(
      input.uri,
      firstMaxSize,
      firstBitrate,
      (p) => onProgress(p * 0.85),
      signal,
    );
    checkCancelled(signal);

    const firstSize = fileSize(firstUri);
    let winnerUri = firstUri;

    if (firstSize > targetBytes) {
      const overshootRatio = targetBytes / Math.max(firstSize, 1);
      const retryBitrate = clamp(
        Math.round(firstBitrate * overshootRatio * 0.82),
        80_000,
        Math.max(80_000, firstBitrate - 20_000),
      );
      const retryMaxSize =
        retryBitrate < 300_000
          ? Math.min(firstMaxSize, 480)
          : retryBitrate < 600_000
            ? Math.min(firstMaxSize, 640)
            : firstMaxSize;

      secondUri = await runVideoPass(
        input.uri,
        retryMaxSize,
        retryBitrate,
        (p) => onProgress(0.85 + p * 0.14),
        signal,
      );
      checkCancelled(signal);

      const secondSize = fileSize(secondUri);
      if (secondSize > 0 && secondSize < firstSize) {
        deleteFile(firstUri);
        firstUri = null;
        winnerUri = secondUri;
      } else {
        deleteFile(secondUri);
        secondUri = null;
      }
    }

    onProgress(0.99);
    const output = await copyToOutput(winnerUri, `${baseName(input.name)}-compressed.mp4`);
    onProgress(1);

    const hitTarget = output.size <= targetBytes;
    return {
      output,
      mimeType: VIDEO_MIME,
      beforeBytes: input.size,
      afterBytes: output.size,
      targetBytes,
      hitTarget,
      note: hitTarget
        ? undefined
        : 'Retried at a lower bitrate, but the video duration requires more data than the target allows.',
    };
  } catch (e) {
    if (signal.cancelled) throw new CancelledError();
    throw e;
  } finally {
    signal.onCancel = undefined;
    if (firstUri) deleteFile(firstUri);
    if (secondUri) deleteFile(secondUri);
  }
}

export function compressToTarget(
  input: TargetCompressInput,
  targetBytes: number,
  onProgress: (fraction: number) => void,
): TargetCompressJob {
  const signal: CancelSignal = { cancelled: false };

  const runner = async (): Promise<TargetCompressResult> => {
    switch (input.kind) {
      case 'image':
        return compressImageToTarget(input, targetBytes, onProgress, signal);
      case 'pdf':
        return compressPdfToTarget(input, targetBytes, onProgress, signal);
      case 'video':
        return compressVideoToTarget(input, targetBytes, onProgress, signal);
    }
  };

  return {
    result: runner(),
    cancel: () => {
      signal.cancelled = true;
      signal.onCancel?.();
    },
  };
}

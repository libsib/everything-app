/**
 * The ONLY file in the app that talks to the native compression library.
 * Swap the implementation here (e.g. a custom Media3/AVFoundation Expo module)
 * without touching screens or hooks.
 */
import { getVideoMetaData, Video } from 'react-native-compressor';

import { toFileUri } from '@/core/media';
import type { Preset } from '@everything/media/video/compress';

export type CompressJob = {
  /** Resolves with the output file:// uri. Rejects if cancelled or failed. */
  result: Promise<string>;
  cancel: () => void;
};

export function compressVideo(
  inputUri: string,
  preset: Preset,
  onProgress: (fraction: number) => void,
): CompressJob {
  let cancellationId: string | null = null;
  let cancelled = false;

  const result = Video.compress(
    inputUri,
    {
      compressionMethod: 'manual',
      maxSize: preset.maxSize,
      bitrate: preset.videoBitrate,
      // Privacy: strip GPS and other metadata from the output.
      preserveMetadata: false,
      getCancellationId: (id: string) => {
        cancellationId = id;
        if (cancelled) Video.cancelCompression(id);
      },
    },
    (progress: number) => onProgress(progress),
  ).then(toFileUri);

  return {
    result,
    cancel: () => {
      cancelled = true;
      if (cancellationId) Video.cancelCompression(cancellationId);
    },
  };
}

export type VideoInfo = { durationMs: number; width: number; height: number };

/**
 * Reads duration and dimensions of a local video. Used for files shared into the app,
 * which arrive without the metadata the gallery picker provides. Returns null on failure.
 */
export async function readVideoInfo(uri: string): Promise<VideoInfo | null> {
  try {
    const meta = await getVideoMetaData(uri);
    // The library reports duration in seconds on both platforms.
    return { durationMs: Math.round(meta.duration * 1000), width: meta.width, height: meta.height };
  } catch {
    return null;
  }
}

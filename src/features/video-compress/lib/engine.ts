/**
 * The ONLY file in the app that talks to the native compression library.
 * Swap the implementation here (e.g. a custom Media3/AVFoundation Expo module)
 * without touching screens or hooks.
 */
import { Video } from 'react-native-compressor';

import { toFileUri } from '@/core/media';

import type { Preset } from './presets';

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

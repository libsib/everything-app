/**
 * The ONLY file in src/ that talks to the local video-trim Expo module.
 */
import { baseName, reserveOutputPath, type OutputFile } from '@/core/media';

import VideoTrim from '../../../../modules/video-trim';

export type TrimmedClip = {
  file: OutputFile;
  durationMs: number;
};

export type TrimJob = {
  result: Promise<TrimmedClip>;
  cancel: () => void;
};

let seq = 0;

export async function loadTimelineThumbnails(
  inputUri: string,
  count = 8,
  maxWidth = 160,
): Promise<string[]> {
  if (!VideoTrim) return [];
  try {
    return await VideoTrim.getThumbnailsAsync(inputUri, count, maxWidth);
  } catch {
    return [];
  }
}

export function trimVideoClip(
  inputUri: string,
  inputName: string,
  { startMs, endMs, includeAudio }: { startMs: number; endMs: number; includeAudio: boolean },
  onProgress: (fraction: number) => void,
): TrimJob {
  const native = VideoTrim;
  if (!native) {
    return {
      result: Promise.reject(
        new Error(
          'Video trimming needs an updated native build (rebuild with `bun run android` or `bun run build:apk`).',
        ),
      ),
      cancel: () => {},
    };
  }

  const jobId = `vt-${Date.now().toString(36)}-${(seq++).toString(36)}`;
  const target = reserveOutputPath(`${baseName(inputName)}-clip.mp4`);

  const sub = native.addListener('onProgress', (event) => {
    if (event.jobId === jobId) onProgress(event.progress);
  });

  const result = native
    .trimAsync(inputUri, target.uri, startMs, endMs, includeAudio, jobId)
    .then((res) => ({
      file: { uri: res.uri, name: target.name, size: res.size },
      durationMs: res.durationMs,
    }))
    .finally(() => {
      sub.remove();
    });

  return {
    result,
    cancel: () => native.cancel(jobId),
  };
}

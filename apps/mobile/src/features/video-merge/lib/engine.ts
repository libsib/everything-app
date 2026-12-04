/**
 * The ONLY file in src/ that talks to the local video-merge Expo module (Android, Media3).
 */
import { Platform } from 'react-native';

import { baseName, reserveOutputPath, type OutputFile } from '@/core/media';

import VideoMerge, { type VideoInfo } from '../../../../modules/video-merge';

export type { VideoInfo };

export type MergedVideo = { file: OutputFile; durationMs: number };

export type MergeJob = { result: Promise<MergedVideo>; cancel: () => void };

export const MERGE_SUPPORTED = Platform.OS === 'android';

let seq = 0;

/** Duration, displayed size and audio presence of a local video. null if unavailable. */
export async function readClipInfo(uri: string): Promise<VideoInfo | null> {
  if (!VideoMerge) return null;
  try {
    return await VideoMerge.getInfoAsync(uri);
  } catch {
    return null;
  }
}

export function mergeVideos(
  inputUris: readonly string[],
  firstName: string,
  { width, height, keepAudio }: { width: number; height: number; keepAudio: boolean },
  onProgress: (fraction: number) => void,
): MergeJob {
  const native = VideoMerge;
  if (!native) {
    const message = MERGE_SUPPORTED
      ? 'Merging videos needs an updated app build.'
      : 'Merging videos is only available on Android for now.';
    return { result: Promise.reject(new Error(message)), cancel: () => {} };
  }

  const jobId = `vm-${Date.now().toString(36)}-${(seq++).toString(36)}`;
  const target = reserveOutputPath(`${baseName(firstName)}-merged.mp4`);
  const sub = native.addListener('onProgress', (e) => {
    if (e.jobId === jobId) onProgress(e.progress);
  });

  const result = native
    .mergeAsync([...inputUris], target.uri, width, height, keepAudio, jobId)
    .then((res) => ({
      file: { uri: res.uri, name: target.name, size: res.size },
      durationMs: res.durationMs,
    }))
    .finally(() => sub.remove());

  return { result, cancel: () => native.cancel(jobId) };
}

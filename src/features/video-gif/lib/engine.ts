/**
 * The ONLY file in src/ that talks to the local video-gif Expo module (Android, FFmpeg).
 */
import { Platform } from 'react-native';

import { baseName, reserveOutputPath, type OutputFile } from '@/core/media';

import VideoGif, { type GifOptions } from '../../../../modules/video-gif';

export type GifJob = { result: Promise<OutputFile>; cancel: () => void };

export const GIF_SUPPORTED = Platform.OS === 'android';

let seq = 0;

export function makeGif(
  inputUri: string,
  inputName: string,
  options: GifOptions,
  onProgress: (fraction: number) => void,
): GifJob {
  const native = VideoGif;
  if (!native) {
    const message = GIF_SUPPORTED
      ? 'Video to GIF needs an updated app build.'
      : 'Video to GIF is only available on Android for now.';
    return { result: Promise.reject(new Error(message)), cancel: () => {} };
  }

  const jobId = `gif-${Date.now().toString(36)}-${(seq++).toString(36)}`;
  const target = reserveOutputPath(`${baseName(inputName)}.gif`);
  const sub = native.addListener('onProgress', (e) => {
    if (e.jobId === jobId) onProgress(e.progress);
  });

  const result = native
    .toGifAsync(inputUri, target.uri, options, jobId)
    .then((res) => ({ uri: res.uri, name: target.name, size: res.size }))
    .finally(() => sub.remove());

  return { result, cancel: () => native.cancel(jobId) };
}

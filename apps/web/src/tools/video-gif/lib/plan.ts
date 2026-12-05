import { buildGifArgs, type GifOptions } from '@everything/media/video/gif';

import { baseName, mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

/** Clip length that fits: the chosen length, cut short at the end of the video. */
export function gifClipSec(startMs: number, lengthSec: number, durationMs: number): number {
  if (!(durationMs > 0)) return lengthSec;
  return Math.max(0, Math.min(lengthSec, (durationMs - startMs) / 1000));
}

export function planGif(file: File, o: GifOptions): PlannedJob {
  const { inputs, paths } = mountFiles([file]);
  const output = outputPath('gif');
  return {
    run: {
      inputs,
      args: () => buildGifArgs(paths[0], output, o),
      output,
      durationSec: o.durationSec,
    },
    name: `${baseName(file.name)}.gif`,
    mime: 'image/gif',
  };
}

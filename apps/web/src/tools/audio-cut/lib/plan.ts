import { buildCutArgs, outputTarget, type CutOptions } from '@everything/media/ffmpeg/audio-cut';
import { formatFFmpegError } from '@everything/media/ffmpeg/audio-convert';

import { baseName, mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

/** Same fade length as the app. */
export const FADE_SEC = 1.5;

export function planCut(file: File, o: CutOptions): PlannedJob {
  const target = outputTarget(file.name, o.format);
  if (!target) throw new Error('This file type can’t be cut without re-encoding. Pick MP3 or M4A.');
  const { inputs, paths } = mountFiles([file]);
  const output = outputPath(target.ext);
  return {
    run: {
      inputs,
      args: () => buildCutArgs(paths[0], output, o),
      output,
      durationSec: o.lengthSec,
      formatError: formatFFmpegError,
    },
    name: `${baseName(file.name)}-cut${target.ext}`,
    mime: target.mime,
  };
}

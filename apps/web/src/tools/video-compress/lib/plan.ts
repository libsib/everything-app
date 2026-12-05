import { buildVideoCompressArgs } from '@everything/media/ffmpeg/compress';
import type { Preset } from '@everything/media/video/compress';

import { baseName, mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

export function planVideoCompress(file: File, preset: Preset, durationSec?: number): PlannedJob {
  const { inputs, paths } = mountFiles([file]);
  const output = outputPath('mp4');
  return {
    run: {
      inputs,
      args: () => buildVideoCompressArgs(paths[0], output, preset),
      output,
      durationSec,
    },
    name: `${baseName(file.name)}-compressed.mp4`,
    mime: 'video/mp4',
  };
}

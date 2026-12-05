import { hasAudioStream, splitInputs } from '@everything/media/ffmpeg/probe';
import {
  buildSpeedArgs,
  expectedOutputDurationSec,
  outputSuffix,
  type SpeedOptions,
} from '@everything/media/ffmpeg/video-speed';

import { baseName, isMp4Family, mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

/**
 * FFmpeg checks the file for an audio track first (the builder needs to know), then runs
 * the app's command. The 1× stream copy is only used for MP4/MOV sources, whose codecs fit
 * the MP4 output.
 */
export function planSpeed(file: File, o: SpeedOptions, durationMs?: number): PlannedJob {
  const { inputs, paths } = mountFiles([file]);
  const output = outputPath('mp4');
  return {
    run: {
      inputs,
      probe: true,
      args: (log) =>
        buildSpeedArgs(paths[0], output, {
          ...o,
          hasAudio: hasAudioStream(splitInputs(log, 1)[0]),
          allowCopy: isMp4Family(file.name),
        }),
      output,
      durationSec: durationMs ? expectedOutputDurationSec(durationMs, o.speed) : undefined,
    },
    name: `${baseName(file.name)}${outputSuffix(o)}.mp4`,
    mime: 'video/mp4',
  };
}

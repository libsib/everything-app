import {
  buildMp3Args,
  formatFFmpegError,
  MP3_MIME,
  type Mp3Bitrate,
} from '@everything/media/ffmpeg/video-to-mp3';

import { baseName, mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

export function planMp3(file: File, bitrate: Mp3Bitrate, durationSec?: number): PlannedJob {
  const { inputs, paths } = mountFiles([file]);
  const output = outputPath('mp3');
  return {
    run: {
      inputs,
      args: () => buildMp3Args(paths[0], output, bitrate),
      output,
      durationSec,
      formatError: formatFFmpegError,
    },
    name: `${baseName(file.name)}.mp3`,
    mime: MP3_MIME,
  };
}

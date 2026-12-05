import type { AudioPreset } from '@everything/media/audio/compress';
import { formatFFmpegError } from '@everything/media/ffmpeg/audio-convert';
import { AUDIO_COMPRESS_TARGET, buildAudioCompressArgs } from '@everything/media/ffmpeg/compress';

import { baseName, mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

export function planAudioCompress(
  file: File,
  preset: AudioPreset,
  durationSec?: number,
): PlannedJob {
  const { inputs, paths } = mountFiles([file]);
  const { ext, mime } = AUDIO_COMPRESS_TARGET;
  const output = outputPath(ext);
  return {
    run: {
      inputs,
      args: () => buildAudioCompressArgs(paths[0], output, preset),
      output,
      durationSec,
      formatError: formatFFmpegError,
    },
    name: `${baseName(file.name)}-compressed${ext}`,
    mime,
  };
}

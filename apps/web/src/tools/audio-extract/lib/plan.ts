import {
  AUDIO_EXTRACT_FORMATS,
  audioCodecOf,
  audioExtractMethod,
  audioExtractName,
  buildAudioExtractArgs,
  formatAudioExtractError,
  NO_AUDIO_MESSAGE,
  type AudioExtractFormat,
  type AudioExtractMethod,
} from '@everything/media/ffmpeg/audio-extract';
import { parseDurationMs, splitInputs } from '@everything/media/ffmpeg/probe';

import { mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

export type ExtractPlan = PlannedJob & {
  /** How the audio was written ('copy' or 'transcode'), known once the probe ran. */
  method: () => AudioExtractMethod | null;
};

/**
 * FFmpeg reads the video's header first: no audio stream → a clear error; AAC audio is
 * copied into the M4A as is (lossless), anything else is encoded, like the app.
 */
export function planAudioExtract(
  file: File,
  format: AudioExtractFormat,
  durationSec?: number,
): ExtractPlan {
  const { inputs, paths } = mountFiles([file]);
  const output = outputPath(AUDIO_EXTRACT_FORMATS[format].ext);
  let method: AudioExtractMethod | null = null;
  return {
    run: {
      inputs,
      probe: true,
      args: (log) => {
        const header = splitInputs(log, 1)[0];
        const codec = audioCodecOf(header);
        if (!codec) throw new Error(NO_AUDIO_MESSAGE);
        method = audioExtractMethod(format, codec);
        return {
          args: buildAudioExtractArgs(paths[0], output, format, codec),
          durationSec: durationSec || parseDurationMs(header) / 1000 || undefined,
        };
      },
      output,
      durationSec,
      formatError: formatAudioExtractError,
    },
    name: audioExtractName(file.name, format),
    mime: AUDIO_EXTRACT_FORMATS[format].mimeType,
    method: () => method,
  };
}

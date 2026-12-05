import {
  buildConvertArgs,
  buildMergeArgs,
  crossfadeAllowed,
  FORMATS,
  formatFFmpegError,
  mergedDurationSec,
  outputName,
  parseDurationMs,
  type EncodeOptions,
  type OggCodec,
} from '@everything/media/ffmpeg/audio-convert';
import { splitInputs } from '@everything/media/ffmpeg/probe';

import { mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

/** The ffmpeg.wasm core ships libvorbis (and libopus); Vorbis is the usual OGG. */
export const WEB_OGG_CODEC: OggCodec = 'libvorbis';

export function planConvert(file: File, o: EncodeOptions, durationSec?: number): PlannedJob {
  const { inputs, paths } = mountFiles([file]);
  const output = outputPath(FORMATS[o.format].ext);
  return {
    run: {
      inputs,
      args: () => buildConvertArgs(paths[0], output, o),
      output,
      durationSec,
      formatError: formatFFmpegError,
    },
    name: outputName(file.name, o.format),
    mime: FORMATS[o.format].mime,
  };
}

/**
 * Merge: FFmpeg reads every file's length first (the crossfade must fit in each clip, and
 * the progress bar needs the total), then joins them.
 */
export function planMerge(
  files: readonly File[],
  o: EncodeOptions,
  crossfadeSec: number,
): PlannedJob {
  const { inputs, paths } = mountFiles(files);
  const output = outputPath(FORMATS[o.format].ext);
  return {
    run: {
      inputs,
      probe: true,
      args: (log) => {
        const durations = splitInputs(log, files.length).map(parseDurationMs);
        if (!crossfadeAllowed(durations, crossfadeSec)) {
          throw new Error(
            `Every file must be longer than ${crossfadeSec * 2} s for a ${crossfadeSec} s crossfade.`,
          );
        }
        return {
          args: buildMergeArgs(paths, output, o, crossfadeSec),
          durationSec: mergedDurationSec(durations, crossfadeSec) || undefined,
        };
      },
      output,
      formatError: formatFFmpegError,
    },
    name: outputName(files[0]?.name ?? 'audio', o.format, '-merged'),
    mime: FORMATS[o.format].mime,
  };
}

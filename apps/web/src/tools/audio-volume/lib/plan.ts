import { hasAudioStream, parseDurationMs, splitInputs } from '@everything/media/ffmpeg/probe';
import {
  audioChannelLayout,
  audioSampleRate,
  buildMeasureArgs,
  buildVolumeArgs,
  fadeOutSkipped,
  formatVolumeError,
  loudnessTarget,
  parseLoudnormJson,
  volumeOutput,
  volumeOutputName,
  type LoudnormMeasurement,
  type MediaKind,
  type VolumeOptions,
} from '@everything/media/ffmpeg/volume';

import { mountFiles, outputPath } from '../../../lib/ffmpeg/paths';
import type { PlannedJob } from '../../../lib/ffmpeg/types';

/** What the run found out, filled in while it goes (read it once the job is done). */
export type VolumeRunInfo = {
  /** Pass-1 loudness (normalize); null when single-pass was used. */
  measured: LoudnormMeasurement | null;
  /** A fade out was asked for but the length wasn't known (or too short). */
  fadeOutSkipped: boolean;
};

export type VolumePlan = PlannedJob & { info: VolumeRunInfo };

const NO_AUDIO = 'This file has no sound track to change.';

/**
 * FFmpeg reads the header first (audio track? length, sample rate, channels), measures the
 * loudness when normalizing (pass 1), then writes the file (pass 2, or single-pass loudnorm
 * if the measurement couldn't be read). Video streams are copied, never re-encoded.
 */
export function planVolume(
  file: File,
  kind: MediaKind,
  o: VolumeOptions,
  durationMs?: number,
): VolumePlan {
  const { inputs, paths } = mountFiles([file]);
  const out = volumeOutput(file.name, kind);
  const output = outputPath(out.ext);
  const info: VolumeRunInfo = { measured: null, fadeOutSkipped: false };
  const header = (log: string) => splitInputs(log, 1)[0];

  return {
    info,
    run: {
      inputs,
      probe: true,
      measure: (log) =>
        o.mode === 'normalize' && hasAudioStream(header(log))
          ? buildMeasureArgs(paths[0], loudnessTarget(o.target))
          : null,
      args: (log, measureLog) => {
        const head = header(log);
        if (!hasAudioStream(head)) throw new Error(NO_AUDIO);
        const ms = parseDurationMs(head) || durationMs || 0;
        const durationSec = ms > 0 ? ms / 1000 : undefined;
        info.measured = o.mode === 'normalize' ? parseLoudnormJson(measureLog ?? '') : null;
        info.fadeOutSkipped = fadeOutSkipped(o, durationSec);
        return {
          args: buildVolumeArgs(paths[0], output, o, out, {
            durationSec,
            sampleRate: audioSampleRate(head),
            channelLayout: audioChannelLayout(head),
            measured: info.measured,
          }),
          durationSec,
        };
      },
      output,
      durationSec: durationMs ? durationMs / 1000 : undefined,
      formatError: formatVolumeError,
    },
    name: volumeOutputName(file.name, o, out),
    mime: out.mime,
  };
}

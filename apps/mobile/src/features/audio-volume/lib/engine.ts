/**
 * The ONLY file in src/features/audio-volume that talks to the local ffmpeg Expo module
 * (Android). Command lines come from @everything/media/ffmpeg/volume (the website runs the
 * same ones in ffmpeg.wasm).
 *
 * Flow: read the header (audio track? length, sample rate, channels) → when normalizing,
 * measure the loudness (pass 1; the module keeps the last ~20 log lines, which hold
 * loudnorm's JSON) → write the file (pass 2, or single-pass loudnorm if the JSON couldn't be
 * read). If the input's own container/codec can't be written, it retries once as M4A / MKV.
 */
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { reserveOutputPath, type OutputFile } from '@/core/media';
import { hasAudioStream, parseDurationMs } from '@everything/media/ffmpeg/probe';
import {
  audioChannelLayout,
  audioSampleRate,
  buildMeasureArgs,
  buildVolumeArgs,
  fadeOutSkipped,
  formatVolumeError,
  loudnessTarget,
  parseLoudnormJson,
  shouldRetryWithFallback,
  toLocalPath,
  volumeOutput,
  volumeOutputName,
  type LoudnormMeasurement,
  type MediaKind,
  type VolumeOptions,
} from '@everything/media/ffmpeg/volume';

import FFmpeg from '../../../../modules/ffmpeg';

export const VOLUME_SUPPORTED = Platform.OS === 'android';

export type VolumeInput = { uri: string; name: string; kind: MediaKind; durationMs: number };

export type VolumeResult = {
  file: OutputFile;
  mimeType: string;
  kind: MediaKind;
  /** Pass-1 loudness when normalizing in two passes; null for single pass / gain. */
  measured: LoudnormMeasurement | null;
  fadeOutSkipped: boolean;
};

export type VolumeJob = { result: Promise<VolumeResult>; cancel: () => void };

let seq = 0;
const nextJobId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

function removeQuietly(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // best-effort cleanup
  }
}

const rejected = (e: unknown): VolumeJob => ({
  result: Promise.reject(e instanceof Error ? e : new Error(String(e))),
  cancel: () => {},
});

/**
 * Changes the volume of an audio file or a video's sound. Progress: 0–0.4 measuring (when
 * normalizing), the rest writing.
 */
export function processVolume(
  input: VolumeInput,
  options: VolumeOptions,
  onProgress: (fraction: number) => void,
): VolumeJob {
  const native = FFmpeg;
  if (!native) {
    return rejected(
      new Error(
        VOLUME_SUPPORTED
          ? 'Volume booster needs an updated app build.'
          : 'Volume booster is only available on Android for now.',
      ),
    );
  }

  let localInput: string;
  try {
    localInput = toLocalPath(input.uri);
  } catch (e) {
    return rejected(e);
  }

  let cancelled = false;
  let activeJobId: string | null = null;
  let progressBase = 0;
  let progressSpan = 1;
  const sub = native.addListener('onProgress', (e) => {
    if (e.jobId === activeJobId) onProgress(progressBase + e.progress * progressSpan);
  });

  const runFfmpeg = async (args: string[], durationSec: number, prefix: string) => {
    if (cancelled) throw new Error('Cancelled');
    const jobId = nextJobId(prefix);
    activeJobId = jobId;
    try {
      return await native.runAsync(args, jobId, durationSec);
    } finally {
      activeJobId = null;
    }
  };

  const outputs: string[] = [];

  const result = (async (): Promise<VolumeResult> => {
    // Header: exits non-zero (no output given) but prints the input's streams.
    const probe = await runFfmpeg(['-hide_banner', '-nostdin', '-i', localInput], 0, 'vol-probe');
    // Only ~20 lines come back: when "Input #0" is among them, the whole header is, so a
    // missing audio stream is certain. Otherwise FFmpeg itself reports it below.
    if (probe.log.includes('Input #0') && !hasAudioStream(probe.log)) {
      throw new Error('This file has no sound track to change.');
    }
    const ms = parseDurationMs(probe.log) || input.durationMs;
    const durationSec = ms > 0 ? ms / 1000 : 0;

    let measured: LoudnormMeasurement | null = null;
    if (options.mode === 'normalize') {
      progressSpan = 0.4;
      const pass1 = await runFfmpeg(
        buildMeasureArgs(localInput, loudnessTarget(options.target)),
        durationSec,
        'vol-measure',
      );
      measured = pass1.code === 0 ? parseLoudnormJson(pass1.log) : null;
      progressBase = 0.4;
      progressSpan = 0.6;
      onProgress(0.4);
    }

    const write = async (fallback: boolean) => {
      const out = volumeOutput(input.name, input.kind, fallback);
      const target = reserveOutputPath(volumeOutputName(input.name, options, out));
      outputs.push(target.uri);
      const args = buildVolumeArgs(localInput, toLocalPath(target.uri), options, out, {
        durationSec: durationSec || undefined,
        sampleRate: audioSampleRate(probe.log),
        channelLayout: audioChannelLayout(probe.log),
        measured,
      });
      const res = await runFfmpeg(args, durationSec, 'vol');
      const file = new File(target.uri);
      const okFile = res.code === 0 && file.exists && file.size > 0;
      return { res, out, target, file, okFile };
    };

    let attempt = await write(false);
    if (!attempt.okFile && !cancelled && shouldRetryWithFallback(attempt.res.log)) {
      removeQuietly(attempt.target.uri);
      attempt = await write(true);
    }
    if (!attempt.okFile) throw new Error(formatVolumeError(attempt.res.code, attempt.res.log));

    return {
      file: { uri: attempt.target.uri, name: attempt.target.name, size: attempt.file.size },
      mimeType: attempt.out.mime,
      kind: input.kind,
      measured,
      fadeOutSkipped: fadeOutSkipped(options, durationSec || undefined),
    };
  })()
    .catch((e: unknown) => {
      outputs.forEach(removeQuietly);
      throw e;
    })
    .finally(() => sub.remove());

  return {
    result,
    cancel: () => {
      cancelled = true;
      if (activeJobId) native.cancel(activeJobId);
    },
  };
}

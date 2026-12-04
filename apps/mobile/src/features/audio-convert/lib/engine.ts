/**
 * The ONLY file in src/features/audio-convert that talks to the local ffmpeg Expo module (Android).
 */
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { reserveOutputPath, writeZip, type OutputFile } from '@/core/media';
import {
  buildConvertArgs,
  buildEncoderProbeArgs,
  buildMergeArgs,
  buildProbeArgs,
  encoderProbeSaysAvailable,
  FORMATS,
  formatFFmpegError,
  mergedDurationSec,
  outputName,
  parseDurationMs,
  toLocalPath,
  type EncodeOptions,
  type OggCodec,
} from '@everything/media/ffmpeg/audio-convert';

import FFmpeg from '../../../../modules/ffmpeg';

export const AUDIO_CONVERT_SUPPORTED = Platform.OS === 'android';

export type AudioInput = { uri: string; name: string; durationMs: number };
export type AudioResult = { file: OutputFile; mimeType: string; durationMs: number };
export type AudioJob = { result: Promise<AudioResult>; cancel: () => void };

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

const unsupported = (): AudioJob => ({
  result: Promise.reject(
    new Error(
      AUDIO_CONVERT_SUPPORTED
        ? 'Audio converter needs an updated app build.'
        : 'Audio converter is only available on Android for now.',
    ),
  ),
  cancel: () => {},
});

const failed = (e: unknown): AudioJob => ({
  result: Promise.reject(e instanceof Error ? e : new Error(String(e))),
  cancel: () => {},
});

/** Duration of a local audio file read from FFmpeg's input header. 0 if unknown. */
export async function probeDurationMs(uri: string): Promise<number> {
  const native = FFmpeg;
  if (!native) return 0;
  try {
    const { log } = await native.runAsync(
      buildProbeArgs(toLocalPath(uri)),
      nextJobId('ac-probe'),
      0,
    );
    return parseDurationMs(log);
  } catch {
    return 0;
  }
}

let oggCodecPromise: Promise<OggCodec | null> | null = null;

/** Which OGG encoder the bundled FFmpeg has (libvorbis preferred), or null. Cached. */
export function detectOggCodec(): Promise<OggCodec | null> {
  const native = FFmpeg;
  if (!native) return Promise.resolve(null);
  oggCodecPromise ??= (async () => {
    for (const codec of ['libvorbis', 'libopus'] as const) {
      try {
        const { log } = await native.runAsync(buildEncoderProbeArgs(codec), nextJobId('ac-enc'), 0);
        if (encoderProbeSaysAvailable(log)) return codec;
      } catch {
        // try the next encoder
      }
    }
    return null;
  })();
  return oggCodecPromise;
}

/** Runs one FFmpeg job writing to `outName`, with progress, cancel and cleanup. */
function runJob(
  prefix: string,
  outName: string,
  options: EncodeOptions,
  buildArgs: (localOutput: string) => string[],
  resolveDurationSec: (isCancelled: () => boolean) => Promise<number>,
  onProgress: (fraction: number) => void,
): AudioJob {
  const native = FFmpeg;
  if (!native) return unsupported();

  const out = reserveOutputPath(outName);
  let args: string[];
  try {
    args = buildArgs(toLocalPath(out.uri));
  } catch (e) {
    return failed(e);
  }

  const jobId = nextJobId(prefix);
  let cancelled = false;

  const result = (async (): Promise<AudioResult> => {
    const durationSec = await resolveDurationSec(() => cancelled);
    if (cancelled) throw new Error('Cancelled');

    const sub = native.addListener('onProgress', (e) => {
      if (e.jobId === jobId) onProgress(e.progress);
    });
    try {
      const { code, log } = await native.runAsync(args, jobId, durationSec);
      const file = new File(out.uri);
      if (code !== 0 || !file.exists || file.size === 0) {
        throw new Error(formatFFmpegError(code, log));
      }
      return {
        file: { uri: out.uri, name: out.name, size: file.size },
        mimeType: FORMATS[options.format].mime,
        durationMs: Math.round(durationSec * 1000),
      };
    } catch (e) {
      removeQuietly(out.uri);
      throw e;
    } finally {
      sub.remove();
    }
  })();

  return {
    result,
    cancel: () => {
      cancelled = true;
      native.cancel(jobId);
    },
  };
}

export function convertAudio(
  input: AudioInput,
  options: EncodeOptions,
  onProgress: (fraction: number) => void,
): AudioJob {
  let localInput: string;
  try {
    localInput = toLocalPath(input.uri);
  } catch (e) {
    return failed(e);
  }
  return runJob(
    'ac',
    outputName(input.name, options.format),
    options,
    (localOutput) => buildConvertArgs(localInput, localOutput, options),
    async () => (input.durationMs > 0 ? input.durationMs : await probeDurationMs(input.uri)) / 1000,
    onProgress,
  );
}

export function mergeAudio(
  inputs: readonly AudioInput[],
  options: EncodeOptions,
  crossfadeSec: number,
  onProgress: (fraction: number) => void,
): AudioJob {
  let localInputs: string[];
  try {
    localInputs = inputs.map((i) => toLocalPath(i.uri));
  } catch (e) {
    return failed(e);
  }
  return runJob(
    'am',
    outputName(inputs[0]?.name ?? 'audio', options.format, '-merged'),
    options,
    (localOutput) => buildMergeArgs(localInputs, localOutput, options, crossfadeSec),
    async (isCancelled) => {
      const durations: number[] = [];
      for (const i of inputs) {
        if (isCancelled()) break;
        durations.push(i.durationMs > 0 ? i.durationMs : await probeDurationMs(i.uri));
      }
      return mergedDurationSec(durations, crossfadeSec);
    },
    onProgress,
  );
}

/** Packs finished outputs into one stored .zip, for sharing many files at once. */
export async function zipOutputs(files: readonly OutputFile[], name: string): Promise<OutputFile> {
  const entries = await Promise.all(
    files.map(async (f) => ({ name: f.name, bytes: await new File(f.uri).bytes() })),
  );
  return writeZip(name, entries);
}

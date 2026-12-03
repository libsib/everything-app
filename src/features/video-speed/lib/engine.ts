/**
 * The ONLY file in src/features/video-speed/ that talks to modules/ffmpeg and react-native-compressor.
 */
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { getVideoMetaData } from 'react-native-compressor';

import { baseName, reserveOutputPath, VIDEO_MIME, type OutputFile } from '@/core/media';

import FFmpeg from '../../../../modules/ffmpeg';
import {
  buildSpeedArgs,
  expectedOutputDurationSec,
  outputSuffix,
  toLocalPath,
  type SpeedOptions,
} from './args';

export type VideoInfo = { durationMs: number; width: number; height: number };

export type SpeedResult = {
  file: OutputFile;
  mimeType: string;
  durationMs: number;
};

export type SpeedJob = {
  result: Promise<SpeedResult>;
  cancel: () => void;
};

export const SPEED_SUPPORTED = Platform.OS === 'android';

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

/** Last meaningful FFmpeg line, e.g. "Invalid data found when processing input". */
function lastLogLine(log: string): string {
  const lines = log
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines[lines.length - 1] ?? '';
}

function isAudioStreamMissingError(log: string): boolean {
  return /matches no streams|does not contain any stream|option af .* cannot be applied/i.test(log);
}

/** Reads duration and dimensions of a local video. Returns null on failure. */
export async function readVideoInfo(uri: string): Promise<VideoInfo | null> {
  try {
    const meta = await getVideoMetaData(uri);
    return {
      durationMs: Math.round(meta.duration * 1000),
      width: meta.width,
      height: meta.height,
    };
  } catch {
    return null;
  }
}

async function inputLacksAudio(
  native: NonNullable<typeof FFmpeg>,
  localInput: string,
): Promise<boolean> {
  try {
    const { log } = await native.runAsync(
      ['-hide_banner', '-nostdin', '-i', localInput],
      nextJobId('vsp-probe'),
      0,
    );
    return /\bVideo:/i.test(log) && !/\bAudio:/i.test(log);
  } catch {
    return false;
  }
}

export function processVideoSpeed(
  inputUri: string,
  inputName: string,
  durationMs: number,
  options: SpeedOptions,
  onProgress: (fraction: number) => void,
): SpeedJob {
  const native = FFmpeg;
  if (!native) {
    const message = SPEED_SUPPORTED
      ? 'Video speed & mute needs an updated app build.'
      : 'Video speed & mute is only available on Android for now.';
    return { result: Promise.reject(new Error(message)), cancel: () => {} };
  }

  let localInput: string;
  try {
    localInput = toLocalPath(inputUri);
  } catch (e) {
    return {
      result: Promise.reject(e instanceof Error ? e : new Error(String(e))),
      cancel: () => {},
    };
  }

  const out = reserveOutputPath(`${baseName(inputName)}${outputSuffix(options)}.mp4`);
  const localOutput = toLocalPath(out.uri);

  let cancelled = false;
  let activeJobId: string | null = null;

  const sub = native.addListener('onProgress', (e) => {
    if (e.jobId === activeJobId) onProgress(e.progress);
  });

  const runPass = async (passOptions: SpeedOptions, expectedSec: number) => {
    if (cancelled) throw new Error('Cancelled');
    const args = buildSpeedArgs(localInput, localOutput, passOptions);
    const jobId = nextJobId('vsp');
    activeJobId = jobId;
    return native.runAsync(args, jobId, expectedSec);
  };

  const result = (async (): Promise<SpeedResult> => {
    let resolvedDurationMs = durationMs;
    if (resolvedDurationMs <= 0) {
      const info = await readVideoInfo(inputUri);
      if (cancelled) throw new Error('Cancelled');
      if (info && info.durationMs > 0) resolvedDurationMs = info.durationMs;
    }

    const expectedSec = expectedOutputDurationSec(resolvedDurationMs, options.speed);

    let res = await runPass(options, expectedSec);

    // If the video has no audio track and FFmpeg failed applying audio filters, retry without audio.
    if (
      res.code !== 0 &&
      !options.mute &&
      options.hasAudio !== false &&
      (isAudioStreamMissingError(res.log) || (await inputLacksAudio(native, localInput)))
    ) {
      removeQuietly(out.uri);
      res = await runPass({ ...options, hasAudio: false }, expectedSec);
    }

    const file = new File(out.uri);
    if (res.code !== 0 || !file.exists || file.size === 0) {
      const detail = lastLogLine(res.log);
      throw new Error(detail ? `FFmpeg failed: ${detail}` : `FFmpeg failed (code ${res.code}).`);
    }

    return {
      file: { uri: out.uri, name: out.name, size: file.size },
      mimeType: VIDEO_MIME,
      durationMs: Math.round(expectedSec * 1000),
    };
  })()
    .catch((e: unknown) => {
      removeQuietly(out.uri);
      throw e;
    })
    .finally(() => {
      activeJobId = null;
      sub.remove();
    });

  return {
    result,
    cancel: () => {
      cancelled = true;
      if (activeJobId) native.cancel(activeJobId);
    },
  };
}

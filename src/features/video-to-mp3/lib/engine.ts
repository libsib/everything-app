/**
 * The ONLY file in src/features/video-to-mp3 that talks to the local ffmpeg Expo module (Android).
 */
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { getVideoMetaData } from 'react-native-compressor';

import { baseName, reserveOutputPath, type OutputFile } from '@/core/media';

import FFmpeg from '../../../../modules/ffmpeg';

export type Mp3Bitrate = '128' | '192' | '320';

export const MP3_BITRATE_OPTIONS: readonly {
  value: Mp3Bitrate;
  label: string;
  hint: string;
}[] = [
  { value: '128', label: '128 kbps', hint: 'Smaller' },
  { value: '192', label: '192 kbps', hint: 'Balanced' },
  { value: '320', label: '320 kbps', hint: 'Best' },
];

export const MP3_MIME = 'audio/mpeg';
export const VIDEO_TO_MP3_SUPPORTED = Platform.OS === 'android';

export type VideoMeta = { durationMs: number; width: number; height: number };

export type Mp3Result = {
  file: OutputFile;
  durationMs: number;
  bitrate: Mp3Bitrate;
};

export type Mp3Job = {
  result: Promise<Mp3Result>;
  cancel: () => void;
};

let seq = 0;

/** `file:///a%20b.mp4` -> `/a b.mp4`. Throws for content:// and other non-local URIs. */
function toLocalPath(uri: string): string {
  if (uri.startsWith('/')) return uri;
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(uri);
  if (!match || match[1].toLowerCase() !== 'file') {
    throw new Error(
      `Only local files can be converted (got ${match ? `${match[1]}://` : uri}). Pick the file again.`,
    );
  }
  return decodeURIComponent(uri.replace(/^file:\/\//i, ''));
}

function removeQuietly(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // best-effort cleanup
  }
}

function lastLogLine(log: string): string {
  const lines = log
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines[lines.length - 1] ?? '';
}

function formatFFmpegError(code: number, log: string): string {
  if (/does not contain any stream|matches no streams|no audio/i.test(log)) {
    return 'This video does not have an audio track to export.';
  }
  const detail = lastLogLine(log);
  return detail ? `FFmpeg failed: ${detail}` : `FFmpeg failed (code ${code}).`;
}

export function buildMp3Args(inputPath: string, outputPath: string, bitrate: Mp3Bitrate): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i',
    inputPath,
    '-vn',
    '-sn',
    '-dn',
    '-c:a',
    'libmp3lame',
    '-b:a',
    `${bitrate}k`,
    outputPath,
  ];
}

/**
 * Looks up duration and dimensions of a local video via react-native-compressor.
 * Returns null if metadata cannot be read.
 */
export async function readVideoMeta(uri: string): Promise<VideoMeta | null> {
  try {
    const meta = await getVideoMetaData(uri);
    const durationMs = Number.isFinite(meta.duration) ? Math.round(meta.duration * 1000) : 0;
    return { durationMs, width: meta.width, height: meta.height };
  } catch {
    return null;
  }
}

export function convertVideoToMp3(
  inputUri: string,
  inputName: string,
  durationMs: number,
  bitrate: Mp3Bitrate,
  onProgress: (fraction: number) => void,
): Mp3Job {
  const fail = (message: string): Mp3Job => ({
    result: Promise.reject(new Error(message)),
    cancel: () => {},
  });

  const native = FFmpeg;
  if (!native) {
    return fail(
      VIDEO_TO_MP3_SUPPORTED
        ? 'Video to MP3 needs an updated app build.'
        : 'Video to MP3 is only available on Android for now.',
    );
  }

  const out = reserveOutputPath(`${baseName(inputName)}.mp3`);
  let args: string[];
  try {
    args = buildMp3Args(toLocalPath(inputUri), toLocalPath(out.uri), bitrate);
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }

  const jobId = `mp3-${Date.now().toString(36)}-${(seq++).toString(36)}`;
  let cancelled = false;

  const result = (async (): Promise<Mp3Result> => {
    let resolvedDurationMs = durationMs > 0 ? durationMs : 0;
    if (resolvedDurationMs <= 0) {
      const meta = await readVideoMeta(inputUri);
      if (cancelled) throw new Error('Cancelled');
      if (meta && meta.durationMs > 0) resolvedDurationMs = meta.durationMs;
    }

    if (cancelled) throw new Error('Cancelled');

    const sub = native.addListener('onProgress', (e) => {
      if (e.jobId === jobId) onProgress(e.progress);
    });

    try {
      const { code, log } = await native.runAsync(args, jobId, resolvedDurationMs / 1000);
      const file = new File(out.uri);
      if (code !== 0 || !file.exists || file.size === 0) {
        throw new Error(formatFFmpegError(code, log));
      }
      return {
        file: { uri: out.uri, name: out.name, size: file.size },
        durationMs: resolvedDurationMs,
        bitrate,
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

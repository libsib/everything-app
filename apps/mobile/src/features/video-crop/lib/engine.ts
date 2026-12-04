/**
 * The ONLY file in src/features/video-crop/ that talks to modules/ffmpeg and react-native-compressor.
 */
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { getVideoMetaData } from 'react-native-compressor';

import { baseName, reserveOutputPath, VIDEO_MIME, type OutputFile } from '@/core/media';

import FFmpeg from '../../../../modules/ffmpeg';
import {
  buildCropArgs,
  buildProbeArgs,
  outputSuffix,
  parseDisplaySize,
  planFrame,
  toLocalPath,
  type AudioMode,
  type CropOptions,
  type Size,
} from './args';

export type CropResult = {
  file: OutputFile;
  mimeType: string;
  output: Size;
};

export type CropJob = {
  result: Promise<CropResult>;
  cancel: () => void;
};

export const CROP_SUPPORTED = Platform.OS === 'android';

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

/**
 * Upright (post-rotation-metadata) size, read by FFmpeg itself so it matches what the
 * export will see. expo-video and react-native-compressor report the coded size on Android.
 */
export async function probeDisplaySize(uri: string): Promise<Size | null> {
  const native = FFmpeg;
  if (!native) return null;
  try {
    const { log } = await native.runAsync(
      buildProbeArgs(toLocalPath(uri)),
      nextJobId('vcr-probe'),
      0,
    );
    return parseDisplaySize(log);
  } catch {
    return null;
  }
}

async function readDurationMs(uri: string): Promise<number> {
  try {
    const meta = await getVideoMetaData(uri);
    return Math.round(meta.duration * 1000);
  } catch {
    return 0;
  }
}

/**
 * @param displaySize upright size if already known (from `probeDisplaySize` or the gallery
 *   picker); probed here otherwise.
 */
export function processVideoCrop(
  inputUri: string,
  inputName: string,
  durationMs: number,
  displaySize: Size | null,
  options: CropOptions,
  onProgress: (fraction: number) => void,
): CropJob {
  const native = FFmpeg;
  if (!native) {
    const message = CROP_SUPPORTED
      ? 'Crop & rotate needs an updated app build.'
      : 'Crop & rotate is only available on Android for now.';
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

  const result = (async (): Promise<CropResult> => {
    const size = displaySize ?? (await probeDisplaySize(inputUri));
    if (cancelled) throw new Error('Cancelled');
    if (!size) throw new Error('Could not read the video size. Is this a valid video file?');

    const durationSec = (durationMs > 0 ? durationMs : await readDurationMs(inputUri)) / 1000;
    if (cancelled) throw new Error('Cancelled');

    const plan = planFrame(size, options);

    const runPass = async (audio: AudioMode) => {
      if (cancelled) throw new Error('Cancelled');
      const jobId = nextJobId('vcr');
      activeJobId = jobId;
      return native.runAsync(
        buildCropArgs(localInput, localOutput, plan, options, audio),
        jobId,
        durationSec,
      );
    };

    // Copy audio as-is; if the codec can't go into MP4 (or copying fails), re-encode to AAC.
    let res = await runPass('copy');
    if (res.code !== 0) {
      removeQuietly(out.uri);
      onProgress(0);
      res = await runPass('aac');
    }

    const file = new File(out.uri);
    if (res.code !== 0 || !file.exists || file.size === 0) {
      const detail = lastLogLine(res.log);
      throw new Error(detail ? `FFmpeg failed: ${detail}` : `FFmpeg failed (code ${res.code}).`);
    }

    return {
      file: { uri: out.uri, name: out.name, size: file.size },
      mimeType: VIDEO_MIME,
      output: plan.output,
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

/**
 * Pure FFmpeg argument building for Video speed & mute (no native imports — unit-testable).
 */

import { toLocalPath as localPath } from './local-path';

export const SPEED_PRESETS = [
  { value: 0.25, label: '0.25×', hint: 'Slowest' },
  { value: 0.5, label: '0.5×', hint: 'Half' },
  { value: 1, label: '1×', hint: 'Normal' },
  { value: 1.5, label: '1.5×', hint: 'Fast' },
  { value: 2, label: '2×', hint: 'Double' },
  { value: 4, label: '4×', hint: 'Fastest' },
] as const;

export type SpeedValue = (typeof SPEED_PRESETS)[number]['value'];

export type SpeedOptions = {
  speed: SpeedValue;
  mute: boolean;
  reverse: boolean;
  /** Set false when the source video is known to have no audio stream. */
  hasAudio?: boolean;
  /**
   * Allow the stream-copy shortcut at 1× (default true). The output is always MP4, so set
   * false when the source's codecs may not fit MP4 (e.g. a WebM on the website).
   */
  allowCopy?: boolean;
};

/** `file:///a%20b.ext` -> `/a b.ext`. Throws for content:// and other non-local URIs. */
export const toLocalPath = (uri: string): string =>
  localPath(uri, 'Only local video files are supported');

/**
 * FFmpeg's `atempo` filter only accepts values in [0.5, 2.0].
 * Chain factors cleanly for slower (0.25×) or faster (4×) speeds.
 */
export function buildAtempoChain(speed: number): string[] {
  if (!Number.isFinite(speed) || speed <= 0) {
    throw new Error(`Invalid speed factor: ${speed}`);
  }
  const filters: string[] = [];
  let remaining = speed;

  while (remaining < 0.5 - 1e-9) {
    filters.push('atempo=0.5');
    remaining /= 0.5;
  }
  while (remaining > 2.0 + 1e-9) {
    filters.push('atempo=2.0');
    remaining /= 2.0;
  }
  if (Math.abs(remaining - 1) > 1e-6) {
    filters.push(`atempo=${Number(remaining.toFixed(4))}`);
  }
  return filters;
}

/** True when the operation can drop audio without re-encoding video. */
export function isFastMuteCopy(o: SpeedOptions): boolean {
  return o.speed === 1 && !o.reverse && o.mute;
}

export function expectedOutputDurationSec(durationMs: number, speed: SpeedValue): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 0;
  return durationMs / 1000 / speed;
}

export function outputSuffix(o: SpeedOptions): string {
  const parts: string[] = [];
  if (o.speed !== 1) parts.push(`${o.speed}x`);
  if (o.reverse) parts.push('rev');
  if (o.mute) parts.push('muted');
  return parts.length > 0 ? `-${parts.join('-')}` : '-speed';
}

export function buildSpeedArgs(inputPath: string, outputPath: string, o: SpeedOptions): string[] {
  const args = ['-hide_banner', '-nostdin', '-y', '-i', inputPath];
  const dropAudio = o.mute || o.hasAudio === false;

  // Fast stream copy when only muting at normal speed without reversing.
  if (o.speed === 1 && !o.reverse && o.allowCopy !== false) {
    if (dropAudio) {
      args.push('-map', '0:v:0', '-c:v', 'copy', '-an');
    } else {
      args.push('-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy');
    }
    args.push('-movflags', '+faststart', outputPath);
    return args;
  }

  const vf: string[] = [];
  if (o.reverse) vf.push('reverse');
  if (o.speed !== 1) {
    const ptsFactor = Number((1 / o.speed).toFixed(6));
    vf.push(`setpts=${ptsFactor}*PTS`);
  }

  if (dropAudio) {
    args.push('-map', '0:v:0', '-an');
  } else {
    args.push('-map', '0:v:0', '-map', '0:a:0?');
  }

  if (vf.length > 0) args.push('-vf', vf.join(','));
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p');

  if (!dropAudio) {
    const af: string[] = [];
    if (o.reverse) af.push('areverse');
    if (o.speed !== 1) af.push(...buildAtempoChain(o.speed));
    if (af.length > 0) args.push('-af', af.join(','));
    args.push('-c:a', 'aac', '-b:a', '192k');
  }

  args.push('-movflags', '+faststart', outputPath);
  return args;
}

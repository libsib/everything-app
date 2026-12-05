/**
 * Pure FFmpeg argument building for Cut clip (video trim). The app trims with Media3; the
 * website runs these with ffmpeg.wasm.
 *
 * Two modes:
 * - `copy`: no re-encode, so it is fast and lossless, but the cut snaps to the keyframe at or
 *   before the start (the clip may begin a little early).
 * - `exact`: re-encodes (H.264 + AAC) so the cut lands on the chosen frame. Much slower.
 */

export type TrimMode = 'copy' | 'exact';

export type TrimOptions = {
  startSec: number;
  endSec: number;
  includeAudio: boolean;
  mode: TrimMode;
};

export type TrimTarget = { ext: string; mime: string };

const MP4: TrimTarget = { ext: '.mp4', mime: 'video/mp4' };

/** Containers a stream copy can keep, keyed by source extension. */
const COPY_TARGETS: Record<string, TrimTarget> = {
  mp4: MP4,
  m4v: MP4,
  '3gp': MP4,
  mov: { ext: '.mov', mime: 'video/quicktime' },
  webm: { ext: '.webm', mime: 'video/webm' },
  mkv: { ext: '.mkv', mime: 'video/x-matroska' },
};

/** Where the clip goes: the source's own container for a copy, MP4 when re-encoding. */
export function trimTarget(fileName: string, mode: TrimMode): TrimTarget {
  if (mode === 'exact') return MP4;
  const dot = fileName.lastIndexOf('.');
  const ext = dot > 0 ? fileName.slice(dot + 1).toLowerCase() : '';
  return COPY_TARGETS[ext] ?? MP4;
}

const sec = (n: number) => Math.max(0, n).toFixed(3);

export function clipLengthSec(o: Pick<TrimOptions, 'startSec' | 'endSec'>): number {
  return Math.max(0, o.endSec - o.startSec);
}

export function buildTrimArgs(inputPath: string, outputPath: string, o: TrimOptions): string[] {
  const length = clipLengthSec(o);
  if (!(length > 0)) throw new Error('Pick a longer clip.');
  const args = ['-hide_banner', '-nostdin', '-y', '-ss', sec(o.startSec), '-i', inputPath];
  args.push('-t', sec(length), '-map', '0:v:0');
  if (o.includeAudio) args.push('-map', '0:a:0?');
  if (o.mode === 'copy') {
    // Timestamps restart at 0 so players don't show a frozen or black lead-in.
    args.push('-c', 'copy', '-avoid_negative_ts', 'make_zero');
  } else {
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p');
    if (o.includeAudio) args.push('-c:a', 'aac', '-b:a', '192k');
  }
  if (!o.includeAudio) args.push('-an');
  args.push('-sn', '-dn');
  if (/\.(mp4|mov)$/i.test(outputPath)) args.push('-movflags', '+faststart');
  args.push(outputPath);
  return args;
}

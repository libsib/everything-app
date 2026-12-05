/**
 * Pure FFmpeg argument building for Merge videos. The app merges with Media3; the website
 * runs this with ffmpeg.wasm. Frame maths (`outputSize`) lives in `video/merge`.
 *
 * Every clip is scaled to fit the output frame, padded (never stretched), set to one frame
 * rate and pixel format, then joined with the concat filter. Audio is resampled to one
 * format and padded/cut to its clip's length so later clips stay in sync; clips without
 * sound get silence.
 */
import { MIN_CLIPS } from '../video/merge';

export type MergeInput = {
  path: string;
  /** Whether the clip has an audio stream. */
  hasAudio: boolean;
  /** Clip length in seconds (needed to pad/cut audio to the video). */
  durationSec: number;
};

export type VideoMergeOptions = {
  width: number;
  height: number;
  /** Keep a sound track (silence fills clips without audio). */
  keepAudio: boolean;
  fps?: number;
};

const AUDIO_FORMAT = 'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo';

const dur = (sec: number) => Math.max(0.04, sec).toFixed(3);

export function buildVideoMergeFilter(inputs: readonly MergeInput[], o: VideoMergeOptions): string {
  if (inputs.length < MIN_CLIPS) throw new Error(`Need at least ${MIN_CLIPS} clips to merge.`);
  const { width: w, height: h } = o;
  const fps = o.fps ?? 30;
  const parts: string[] = [];
  const joins: string[] = [];
  inputs.forEach((input, i) => {
    parts.push(
      `[${i}:v:0]scale=${w}:${h}:force_original_aspect_ratio=decrease,` +
        `pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${fps},format=yuv420p[v${i}]`,
    );
    joins.push(`[v${i}]`);
    if (!o.keepAudio) return;
    const d = dur(input.durationSec);
    parts.push(
      input.hasAudio
        ? `[${i}:a:0]aresample=48000,${AUDIO_FORMAT},apad,atrim=0:${d},asetpts=PTS-STARTPTS[a${i}]`
        : `anullsrc=channel_layout=stereo:sample_rate=48000,${AUDIO_FORMAT},atrim=0:${d}[a${i}]`,
    );
    joins.push(`[a${i}]`);
  });
  const outs = o.keepAudio ? '[vout][aout]' : '[vout]';
  parts.push(`${joins.join('')}concat=n=${inputs.length}:v=1:a=${o.keepAudio ? 1 : 0}${outs}`);
  return parts.join(';');
}

export function buildVideoMergeArgs(
  inputs: readonly MergeInput[],
  outputPath: string,
  o: VideoMergeOptions,
): string[] {
  const args = ['-hide_banner', '-nostdin', '-y'];
  for (const input of inputs) args.push('-i', input.path);
  args.push('-filter_complex', buildVideoMergeFilter(inputs, o), '-map', '[vout]');
  if (o.keepAudio) args.push('-map', '[aout]');
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p');
  args.push(...(o.keepAudio ? ['-c:a', 'aac', '-b:a', '192k'] : ['-an']));
  args.push('-map_metadata', '-1', '-movflags', '+faststart', outputPath);
  return args;
}

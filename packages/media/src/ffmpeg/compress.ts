/**
 * Pure FFmpeg argument building for Compress video and Compress audio. The app uses
 * react-native-compressor; the website runs these with ffmpeg.wasm, using the same presets
 * (`video/compress`, `audio/compress`).
 */
import type { AudioPreset } from '../audio/compress';
import type { Preset } from '../video/compress';

/**
 * Scale filter that caps the longest edge at `maxSize` (never upscales) and keeps both
 * sides even for H.264. The quotes protect the commas inside the expressions.
 */
export function longEdgeScale(maxSize: number): string {
  const m = Math.max(2, Math.round(maxSize));
  return (
    `scale='if(gte(iw,ih),trunc(min(iw,${m})/2)*2,-2)'` +
    `:'if(gte(iw,ih),-2,trunc(min(ih,${m})/2)*2)'`
  );
}

/** Video: H.264 at the preset's bitrate (capped peaks), AAC 128k, metadata (GPS) dropped. */
export function buildVideoCompressArgs(
  inputPath: string,
  outputPath: string,
  preset: Pick<Preset, 'maxSize' | 'videoBitrate'>,
): string[] {
  const k = (bits: number) => `${Math.round(bits / 1000)}k`;
  return [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i',
    inputPath,
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-vf',
    `${longEdgeScale(preset.maxSize)},format=yuv420p`,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-b:v',
    k(preset.videoBitrate),
    '-maxrate',
    k(preset.videoBitrate * 1.5),
    '-bufsize',
    k(preset.videoBitrate * 2),
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    // Privacy: strip GPS and other metadata, like the app.
    '-map_metadata',
    '-1',
    '-movflags',
    '+faststart',
    outputPath,
  ];
}

export const AUDIO_COMPRESS_TARGET = { ext: '.m4a', mime: 'audio/mp4' } as const;

/** Audio: first audio stream to AAC (.m4a) at the preset's bitrate, tags kept. */
export function buildAudioCompressArgs(
  inputPath: string,
  outputPath: string,
  preset: Pick<AudioPreset, 'bitrate'>,
): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i',
    inputPath,
    '-map',
    '0:a:0',
    '-vn',
    '-sn',
    '-dn',
    '-map_metadata',
    '0',
    '-c:a',
    'aac',
    '-b:a',
    `${Math.round(preset.bitrate / 1000)}k`,
    '-movflags',
    '+faststart',
    outputPath,
  ];
}

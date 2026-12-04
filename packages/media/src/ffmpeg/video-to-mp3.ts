/**
 * Pure FFmpeg argument building for Video to MP3 (no native imports — unit-testable).
 */
import { toLocalPath as localPath } from './local-path';
import { lastLogLine } from './log';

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

/** `file:///a%20b.mp4` -> `/a b.mp4`. Throws for content:// and other non-local URIs. */
export const toLocalPath = (uri: string): string =>
  localPath(uri, 'Only local files can be converted');

export function formatFFmpegError(code: number, log: string): string {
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

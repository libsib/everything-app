/**
 * Extract audio: the formats the app offers (its native module on Android) and the FFmpeg
 * command that does the same (ffmpeg.wasm on the web):
 *
 * - M4A: AAC audio is copied as is (lossless, fast); anything else is encoded to AAC at
 *   192 kbps, like the app.
 * - WAV: 16-bit PCM.
 */
import { lastLogLine } from './log';

export type AudioExtractFormat = 'm4a' | 'wav';
export type AudioExtractMethod = 'copy' | 'transcode';

export const AUDIO_EXTRACT_FORMATS: Record<AudioExtractFormat, { mimeType: string; ext: string }> =
  {
    m4a: { mimeType: 'audio/mp4', ext: '.m4a' },
    wav: { mimeType: 'audio/wav', ext: '.wav' },
  };

export const AUDIO_EXTRACT_OPTIONS = [
  { value: 'm4a', label: 'M4A (AAC)', hint: 'Small · Fast' },
  { value: 'wav', label: 'WAV', hint: 'Uncompressed' },
] as const satisfies readonly { value: AudioExtractFormat; label: string; hint: string }[];

/** AAC bitrate when the source audio has to be re-encoded (the app's encoder uses the same). */
export const AAC_TRANSCODE_KBPS = 192;

export const NO_AUDIO_MESSAGE = 'This video has no audio track.';

/**
 * Codec of the first audio stream in FFmpeg's input header, e.g. "aac" from
 * "  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo".
 * Null when there is no audio stream. Plain string scanning (no regex): the log is
 * untrusted input, since file names and tags end up in it.
 */
export function audioCodecOf(probeLog: string): string | null {
  const marker = ': Audio: ';
  for (const line of probeLog.split('\n')) {
    if (!line.trimStart().startsWith('Stream #')) continue;
    const at = line.indexOf(marker);
    if (at < 0) continue;
    const rest = line.slice(at + marker.length);
    let end = 0;
    while (end < rest.length && rest[end] !== ' ' && rest[end] !== ',') end++;
    return rest.slice(0, end).toLowerCase() || null;
  }
  return null;
}

/** M4A copies AAC as is; every other case is encoded. */
export function audioExtractMethod(
  format: AudioExtractFormat,
  sourceCodec: string | null,
): AudioExtractMethod {
  return format === 'm4a' && sourceCodec === 'aac' ? 'copy' : 'transcode';
}

/** The FFmpeg command: first audio stream only, no video/subtitles/data. */
export function buildAudioExtractArgs(
  inputPath: string,
  outputPath: string,
  format: AudioExtractFormat,
  sourceCodec: string | null,
): string[] {
  const codec =
    format === 'wav'
      ? ['-c:a', 'pcm_s16le']
      : audioExtractMethod(format, sourceCodec) === 'copy'
        ? ['-c:a', 'copy']
        : ['-c:a', 'aac', '-b:a', `${AAC_TRANSCODE_KBPS}k`];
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
    ...codec,
    ...(format === 'm4a' ? ['-movflags', '+faststart'] : []),
    outputPath,
  ];
}

/** "Holiday.final.mp4" + m4a → "Holiday.final.m4a". */
export function audioExtractName(videoName: string, format: AudioExtractFormat): string {
  const dot = videoName.lastIndexOf('.');
  const base = dot > 0 ? videoName.slice(0, dot) : videoName;
  return `${base || 'audio'}${AUDIO_EXTRACT_FORMATS[format].ext}`;
}

export function formatAudioExtractError(code: number, log: string): string {
  if (
    log.includes('matches no streams') ||
    log.includes('does not contain any stream') ||
    log.includes("Stream specifier ':a:0'")
  ) {
    return NO_AUDIO_MESSAGE;
  }
  const detail = lastLogLine(log);
  return detail ? `FFmpeg failed: ${detail}` : `FFmpeg failed (code ${code}).`;
}

/**
 * Pure FFmpeg argument building for the audio converter & merger (no native imports — testable).
 */

export type AudioFormat = 'mp3' | 'm4a' | 'wav' | 'ogg';
export type OggCodec = 'libvorbis' | 'libopus';
export type Bitrate = '64' | '128' | '192' | '256' | '320';

export type FormatInfo = { label: string; ext: string; mime: string; lossy: boolean };

export const FORMATS: Record<AudioFormat, FormatInfo> = {
  mp3: { label: 'MP3', ext: '.mp3', mime: 'audio/mpeg', lossy: true },
  m4a: { label: 'M4A', ext: '.m4a', mime: 'audio/mp4', lossy: true },
  wav: { label: 'WAV', ext: '.wav', mime: 'audio/wav', lossy: false },
  ogg: { label: 'OGG', ext: '.ogg', mime: 'audio/ogg', lossy: true },
};

export const FORMAT_ORDER: readonly AudioFormat[] = ['mp3', 'm4a', 'wav', 'ogg'];

export const BITRATES: readonly { value: Bitrate; label: string }[] = [
  { value: '64', label: '64' },
  { value: '128', label: '128' },
  { value: '192', label: '192' },
  { value: '256', label: '256' },
  { value: '320', label: '320' },
];

export type EncodeOptions = {
  format: AudioFormat;
  bitrate: Bitrate;
  mono: boolean;
  /** Which encoder writes OGG. Required when format is 'ogg'. */
  oggCodec?: OggCodec | null;
};

export const MIN_MERGE = 2;
export const MAX_MERGE = 20;

/** `file:///a%20b.mp3` -> `/a b.mp3`. Throws for content:// and other non-local URIs. */
export function toLocalPath(uri: string): string {
  if (uri.startsWith('/')) return uri;
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(uri);
  if (!match || match[1].toLowerCase() !== 'file') {
    throw new Error(
      `Only local audio files are supported (got ${match ? `${match[1]}://` : uri}). Pick the file again.`,
    );
  }
  return decodeURIComponent(uri.replace(/^file:\/\//i, ''));
}

/** Formats the user can pick, given which OGG encoder (if any) the FFmpeg build has. */
export function availableFormats(oggCodec: OggCodec | null): AudioFormat[] {
  return FORMAT_ORDER.filter((f) => f !== 'ogg' || oggCodec !== null);
}

/** Opus only runs at 48 kHz-family rates; everything else is normalised to 44.1 kHz. */
export function targetSampleRate(o: EncodeOptions): number {
  return o.format === 'ogg' && o.oggCodec === 'libopus' ? 48000 : 44100;
}

/** Codec arguments for the chosen output format (after inputs and mapping). */
export function encoderArgs(o: EncodeOptions): string[] {
  const args: string[] = [];
  switch (o.format) {
    case 'mp3':
      args.push('-c:a', 'libmp3lame', '-b:a', `${o.bitrate}k`);
      break;
    case 'm4a':
      args.push('-c:a', 'aac', '-b:a', `${o.bitrate}k`);
      break;
    case 'wav':
      args.push('-c:a', 'pcm_s16le');
      break;
    case 'ogg':
      if (!o.oggCodec) throw new Error('OGG is not supported by this FFmpeg build.');
      args.push('-c:a', o.oggCodec, '-b:a', `${o.bitrate}k`);
      if (o.oggCodec === 'libopus') args.push('-ar', '48000');
      break;
  }
  if (o.mono) args.push('-ac', '1');
  if (o.format === 'm4a') args.push('-movflags', '+faststart');
  return args;
}

export function buildConvertArgs(
  inputPath: string,
  outputPath: string,
  o: EncodeOptions,
): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-i',
    inputPath,
    // First audio stream only: drops cover art, video, subtitles and data tracks.
    '-map',
    '0:a:0',
    '-map_metadata',
    '0',
    ...encoderArgs(o),
    outputPath,
  ];
}

/** Crossfade choices for merging, in seconds (0 = off). */
export const CROSSFADES = [0, 1, 2, 3] as const;
export type CrossfadeSec = (typeof CROSSFADES)[number];

/**
 * Crossfades eat into both neighbours, so every clip must be known and longer than
 * twice the fade (a middle clip loses `d` at each end).
 */
export function crossfadeAllowed(durationsMs: readonly number[], crossfadeSec: number): boolean {
  if (crossfadeSec <= 0) return true;
  return durationsMs.every((ms) => ms > crossfadeSec * 2000);
}

/** Expected length of the merged output in seconds (0 if any input is unknown). */
export function mergedDurationSec(durationsMs: readonly number[], crossfadeSec: number): number {
  if (durationsMs.length === 0 || durationsMs.some((ms) => !(ms > 0))) return 0;
  const total = durationsMs.reduce((s, ms) => s + ms, 0) / 1000;
  return Math.max(0, total - crossfadeSec * (durationsMs.length - 1));
}

/**
 * Joins inputs with the concat *filter* (inputs may differ in codec, rate and channels):
 * each input is resampled and forced to one sample format, rate and layout first.
 * With a crossfade, inputs are chained through acrossfade instead of concat.
 */
export function buildMergeFilter(count: number, o: EncodeOptions, crossfadeSec: number): string {
  if (count < MIN_MERGE) throw new Error(`Need at least ${MIN_MERGE} files to merge.`);
  const rate = targetSampleRate(o);
  const layout = o.mono ? 'mono' : 'stereo';
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    parts.push(
      `[${i}:a:0]aresample=${rate},aformat=sample_fmts=fltp:sample_rates=${rate}:channel_layouts=${layout}[a${i}]`,
    );
  }

  if (crossfadeSec > 0) {
    let prev = 'a0';
    for (let i = 1; i < count; i++) {
      const out = i === count - 1 ? 'out' : `x${i}`;
      parts.push(`[${prev}][a${i}]acrossfade=d=${crossfadeSec}:c1=tri:c2=tri[${out}]`);
      prev = out;
    }
  } else {
    const ins = Array.from({ length: count }, (_, i) => `[a${i}]`).join('');
    parts.push(`${ins}concat=n=${count}:v=0:a=1[out]`);
  }
  return parts.join(';');
}

export function buildMergeArgs(
  inputPaths: readonly string[],
  outputPath: string,
  o: EncodeOptions,
  crossfadeSec: number,
): string[] {
  const args = ['-hide_banner', '-nostdin', '-y'];
  for (const p of inputPaths) args.push('-i', p);
  args.push(
    '-filter_complex',
    buildMergeFilter(inputPaths.length, o, crossfadeSec),
    '-map',
    '[out]',
    // Tags from the first file would mislabel the joined track.
    '-map_metadata',
    '-1',
    ...encoderArgs(o),
    outputPath,
  );
  return args;
}

/** Args that make FFmpeg print an input's header (it then exits non-zero: no output given). */
export function buildProbeArgs(inputPath: string): string[] {
  return ['-hide_banner', '-nostdin', '-i', inputPath];
}

/** "Duration: 00:03:21.45," in an FFmpeg log -> 201450 ms. 0 when missing or N/A. */
export function parseDurationMs(log: string): number {
  const m = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(log);
  if (!m) return 0;
  const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return Number.isFinite(sec) && sec > 0 ? Math.round(sec * 1000) : 0;
}

/** Args that print help for one encoder; unknown encoders print "... is not recognized". */
export function buildEncoderProbeArgs(encoder: string): string[] {
  return ['-hide_banner', '-nostdin', '-h', `encoder=${encoder}`];
}

/**
 * The native module only keeps the last ~20 log lines, which may cut off the "Encoder x"
 * header for long option lists, so any non-empty help without an error counts as available.
 */
export function encoderProbeSaysAvailable(log: string): boolean {
  if (/not recognized|unknown encoder/i.test(log)) return false;
  return log.trim().length > 0;
}

/** "song.flac" + mp3 -> "song.mp3"; merge outputs use "<first>-merged". */
export function outputName(inputName: string, format: AudioFormat, suffix = ''): string {
  const dot = inputName.lastIndexOf('.');
  const base = dot > 0 ? inputName.slice(0, dot) : inputName;
  return `${base || 'audio'}${suffix}${FORMATS[format].ext}`;
}

/** Last meaningful FFmpeg line, e.g. "Invalid data found when processing input". */
export function lastLogLine(log: string): string {
  const lines = log
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines[lines.length - 1] ?? '';
}

export function formatFFmpegError(code: number, log: string): string {
  if (/matches no streams|does not contain any stream|Stream specifier ':a:0'/i.test(log)) {
    return 'This file has no audio track.';
  }
  if (/Unknown encoder|Encoder not found/i.test(log)) {
    return 'This format is not supported by the bundled FFmpeg.';
  }
  const detail = lastLogLine(log);
  return detail ? `FFmpeg failed: ${detail}` : `FFmpeg failed (code ${code}).`;
}

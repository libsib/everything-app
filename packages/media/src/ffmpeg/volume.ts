/**
 * Pure FFmpeg argument building for the volume booster / normalizer (audio files and the
 * sound track of videos). Run by the app's native FFmpeg and by ffmpeg.wasm on the website.
 *
 * - Gain: `volume=<dB>`; a boost also goes through `alimiter`, so peaks are held under
 *   −1 dBFS instead of clipping.
 * - Normalize: EBU R128 `loudnorm`, in two passes when possible: pass 1 measures the file
 *   (`print_format=json` on a null output), pass 2 applies the measured values with
 *   `linear=true` (one clean gain, no pumping). Without a measurement (e.g. the log got cut
 *   off) it falls back to single-pass loudnorm.
 * - Optional fade in / out (`afade`).
 * - Videos: the video stream is copied as is; only the audio is re-encoded.
 */
import { toLocalPath as localPath } from './local-path';

export const MIN_GAIN_DB = -20;
export const MAX_GAIN_DB = 20;
export const GAIN_STEP_DB = 1;
/** Peak ceiling of the boost limiter: −1 dBFS as a linear amplitude. */
export const LIMITER_CEILING = 0.891;

export type VolumeMode = 'gain' | 'normalize';

export const VOLUME_MODE_OPTIONS = [
  { value: 'gain', label: 'Boost / reduce', hint: 'By dB' },
  { value: 'normalize', label: 'Normalize', hint: 'Even loudness' },
] as const satisfies readonly { value: VolumeMode; label: string; hint: string }[];

/** Quick picks for the gain (dB). */
export const GAIN_PRESETS = [-10, -6, 3, 6, 10, 15] as const;

export type LoudnessTargetId = 'voice' | 'music' | 'broadcast';

export type LoudnessTarget = {
  value: LoudnessTargetId;
  label: string;
  hint: string;
  /** Integrated loudness, LUFS. */
  i: number;
  /** True peak, dBTP. */
  tp: number;
  /** Loudness range, LU. */
  lra: number;
};

export const LOUDNESS_TARGETS = [
  { value: 'voice', label: 'Voice / podcast', hint: '−16 LUFS', i: -16, tp: -1.5, lra: 11 },
  { value: 'music', label: 'Music', hint: '−14 LUFS', i: -14, tp: -1, lra: 11 },
  { value: 'broadcast', label: 'Broadcast', hint: '−23 LUFS', i: -23, tp: -2, lra: 15 },
] as const satisfies readonly LoudnessTarget[];

export function loudnessTarget(id: LoudnessTargetId): LoudnessTarget {
  return LOUDNESS_TARGETS.find((t) => t.value === id) ?? LOUDNESS_TARGETS[0];
}

export const FADE_OPTIONS = [0, 1, 2, 3, 5] as const;
export type FadeSec = (typeof FADE_OPTIONS)[number];

export type VolumeOptions = {
  mode: VolumeMode;
  /** Used in 'gain' mode, MIN_GAIN_DB..MAX_GAIN_DB. */
  gainDb: number;
  /** Used in 'normalize' mode. */
  target: LoudnessTargetId;
  fadeInSec: number;
  fadeOutSec: number;
};

/** Clamps and rounds a gain to the allowed range (0.5 dB steps). */
export function clampGainDb(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.min(MAX_GAIN_DB, Math.max(MIN_GAIN_DB, Math.round(db * 2) / 2));
}

/** "+6 dB", "−3 dB", "0 dB". */
export function formatGain(db: number): string {
  const v = clampGainDb(db);
  if (v === 0) return '0 dB';
  return `${v > 0 ? '+' : '−'}${Math.abs(v)} dB`;
}

/** True when the options would change nothing (0 dB and no fades). */
export function isNoop(o: VolumeOptions): boolean {
  return o.mode === 'gain' && clampGainDb(o.gainDb) === 0 && o.fadeInSec <= 0 && o.fadeOutSec <= 0;
}

/** `file:///a%20b.ext` -> `/a b.ext`. Throws for content:// and other non-local URIs. */
export const toLocalPath = (uri: string): string =>
  localPath(uri, 'Only local audio and video files are supported');

// --- Input kind and output container ------------------------------------------------

export type MediaKind = 'audio' | 'video';

const VIDEO_EXTS = ['mp4', 'm4v', 'mov', '3gp', 'mkv', 'webm', 'avi', 'ts', 'mts', 'wmv', 'flv'];
const AUDIO_EXTS = [
  'mp3',
  'm4a',
  'm4b',
  'aac',
  'wav',
  'flac',
  'ogg',
  'oga',
  'opus',
  'wma',
  'amr',
  'aif',
  'aiff',
];

export function extOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

/** Audio or video, from the MIME type first, then the extension. Null when neither. */
export function detectMediaKind(name: string, mime?: string): MediaKind | null {
  const m = (mime ?? '').toLowerCase();
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  const ext = extOf(name);
  if (VIDEO_EXTS.includes(ext)) return 'video';
  if (AUDIO_EXTS.includes(ext)) return 'audio';
  return null;
}

export type VolumeOutput = {
  ext: string;
  mime: string;
  kind: MediaKind;
  /** Audio encoder arguments (after mapping). */
  audioArgs: string[];
  /** Encoder sample rate when it needs one (Opus: 48 kHz). */
  sampleRate?: number;
  /** MP4-family container: add +faststart. */
  mp4: boolean;
};

const lossy = (codec: string, kbps: number) => ['-c:a', codec, '-b:a', `${kbps}k`];

const AUDIO_OUT: Record<string, Omit<VolumeOutput, 'kind'>> = {
  mp3: { ext: 'mp3', mime: 'audio/mpeg', audioArgs: lossy('libmp3lame', 192), mp4: false },
  m4a: { ext: 'm4a', mime: 'audio/mp4', audioArgs: lossy('aac', 192), mp4: true },
  aac: { ext: 'aac', mime: 'audio/aac', audioArgs: lossy('aac', 192), mp4: false },
  wav: { ext: 'wav', mime: 'audio/wav', audioArgs: ['-c:a', 'pcm_s16le'], mp4: false },
  flac: { ext: 'flac', mime: 'audio/flac', audioArgs: ['-c:a', 'flac'], mp4: false },
  ogg: { ext: 'ogg', mime: 'audio/ogg', audioArgs: lossy('libvorbis', 192), mp4: false },
  opus: {
    ext: 'opus',
    mime: 'audio/ogg',
    audioArgs: lossy('libopus', 128),
    sampleRate: 48000,
    mp4: false,
  },
};

const VIDEO_OUT: Record<string, Omit<VolumeOutput, 'kind'>> = {
  mp4: { ext: 'mp4', mime: 'video/mp4', audioArgs: lossy('aac', 192), mp4: true },
  m4v: { ext: 'm4v', mime: 'video/mp4', audioArgs: lossy('aac', 192), mp4: true },
  mov: { ext: 'mov', mime: 'video/quicktime', audioArgs: lossy('aac', 192), mp4: true },
  '3gp': { ext: '3gp', mime: 'video/3gpp', audioArgs: lossy('aac', 128), mp4: true },
  mkv: { ext: 'mkv', mime: 'video/x-matroska', audioArgs: lossy('aac', 192), mp4: false },
  webm: {
    ext: 'webm',
    mime: 'video/webm',
    audioArgs: lossy('libopus', 128),
    sampleRate: 48000,
    mp4: false,
  },
  avi: { ext: 'avi', mime: 'video/x-msvideo', audioArgs: lossy('libmp3lame', 192), mp4: false },
};

/**
 * The output container and audio codec: the input's own format when it can be written,
 * else M4A (audio) / MKV (video, which takes any video codec). `fallback` forces those
 * safe choices, for a retry after the first container/encoder failed.
 */
export function volumeOutput(name: string, kind: MediaKind, fallback = false): VolumeOutput {
  const ext = extOf(name);
  if (kind === 'video') {
    const out = (!fallback && VIDEO_OUT[ext]) || VIDEO_OUT.mkv;
    return { ...out, kind };
  }
  const key = ext === 'm4b' ? 'm4a' : ext === 'oga' ? 'ogg' : ext;
  const out = (!fallback && AUDIO_OUT[key]) || AUDIO_OUT.m4a;
  return { ...out, kind };
}

/** "talk.final.mp3" → "talk.final-louder.mp3" / "-normalized" / "-quieter" / "-faded". */
export function volumeOutputName(name: string, o: VolumeOptions, out: VolumeOutput): string {
  const dot = name.lastIndexOf('.');
  const stem = (dot > 0 ? name.slice(0, dot) : name) || 'audio';
  const gain = clampGainDb(o.gainDb);
  const tag =
    o.mode === 'normalize' ? 'normalized' : gain > 0 ? 'louder' : gain < 0 ? 'quieter' : 'faded';
  return `${stem}-${tag}.${out.ext}`;
}

// --- Probe header facts -------------------------------------------------------------

function streamLines(log: string): string[] {
  return log.split('\n').filter((l) => l.trimStart().startsWith('Stream #'));
}

/** Sample rate of the first audio stream in an FFmpeg header ("…, 44100 Hz, stereo"), or 0. */
export function audioSampleRate(headerLog: string): number {
  const line = streamLines(headerLog).find((l) => l.includes(': Audio:'));
  if (!line) return 0;
  for (const part of line.split(',')) {
    const p = part.trim();
    if (!p.endsWith(' Hz')) continue;
    const n = Number(p.slice(0, -3).trim());
    if (Number.isInteger(n) && n >= 8000 && n <= 384000) return n;
  }
  return 0;
}

const KNOWN_LAYOUTS = [
  'mono',
  'stereo',
  '2.1',
  '3.0',
  '3.1',
  '4.0',
  'quad',
  '5.0',
  '5.0(side)',
  '5.1',
  '5.1(side)',
  '6.1',
  '7.1',
];

/**
 * Channel layout of the first audio stream ("…, 44100 Hz, stereo, fltp"), or '' when it
 * isn't a named layout FFmpeg's filters accept (e.g. "3 channels").
 */
export function audioChannelLayout(headerLog: string): string {
  const line = streamLines(headerLog).find((l) => l.includes(': Audio:'));
  if (!line) return '';
  const parts = line.split(',').map((p) => p.trim());
  const hz = parts.findIndex((p) => p.endsWith(' Hz'));
  const layout = hz >= 0 ? (parts[hz + 1] ?? '') : '';
  return KNOWN_LAYOUTS.includes(layout) ? layout : '';
}

// --- loudnorm measurement -----------------------------------------------------------

export type LoudnormMeasurement = {
  inputI: number;
  inputTp: number;
  inputLra: number;
  inputThresh: number;
  targetOffset: number;
};

/**
 * Pulls loudnorm's JSON block out of an FFmpeg log (the last `{ … "input_i" … }`), with
 * plain string search (no regex: the log also holds file names and metadata). Null when the
 * block is missing or a value isn't a finite number (e.g. "-inf" for a silent file).
 */
export function parseLoudnormJson(log: string): LoudnormMeasurement | null {
  const key = log.lastIndexOf('"input_i"');
  if (key < 0) return null;
  const open = log.lastIndexOf('{', key);
  const close = log.indexOf('}', key);
  if (open < 0 || close < 0) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(log.slice(open, close + 1));
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const num = (k: string): number | null => {
    const v = obj[k];
    const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  const inputI = num('input_i');
  const inputTp = num('input_tp');
  const inputLra = num('input_lra');
  const inputThresh = num('input_thresh');
  const targetOffset = num('target_offset');
  if (
    inputI === null ||
    inputTp === null ||
    inputLra === null ||
    inputThresh === null ||
    targetOffset === null
  ) {
    return null;
  }
  return { inputI, inputTp, inputLra, inputThresh, targetOffset };
}

/** Rounds for the filter string ("-16.00" style values, no exponent). */
const fx = (n: number) => String(Math.round(n * 100) / 100);

/** The loudnorm filter: single pass, or the second pass with `measured`. */
export function loudnormFilter(target: LoudnessTarget, measured?: LoudnormMeasurement): string {
  const base = `loudnorm=I=${target.i}:TP=${target.tp}:LRA=${target.lra}`;
  if (!measured) return base;
  return (
    `${base}:measured_I=${fx(measured.inputI)}:measured_TP=${fx(measured.inputTp)}` +
    `:measured_LRA=${fx(measured.inputLra)}:measured_thresh=${fx(measured.inputThresh)}` +
    `:offset=${fx(measured.targetOffset)}:linear=true`
  );
}

/** Pass 1 of two-pass normalize: measure only (null output); the JSON ends the log. */
export function buildMeasureArgs(inputPath: string, target: LoudnessTarget): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-i',
    inputPath,
    '-map',
    '0:a:0',
    '-vn',
    '-sn',
    '-dn',
    '-af',
    `${loudnormFilter(target)}:print_format=json`,
    '-f',
    'null',
    '-',
  ];
}

export type FilterContext = {
  /** Input length in seconds; needed for a fade out (skipped when unknown). */
  durationSec?: number;
  /** Input sample rate (0/undefined = unknown → 48 kHz after loudnorm). */
  sampleRate?: number;
  /**
   * Input channel layout (see `audioChannelLayout`). loudnorm's output has no layout set,
   * which breaks format negotiation in some FFmpeg builds, so it's pinned back ('' → stereo).
   */
  channelLayout?: string;
  /** Encoder-required rate (Opus), wins over the input's. */
  outputRate?: number;
  /** Pass-1 result; without it normalize runs single-pass. */
  measured?: LoudnormMeasurement | null;
};

/** The audio filter chain for the options, or '' when nothing applies. */
export function buildVolumeFilter(o: VolumeOptions, ctx: FilterContext = {}): string {
  const parts: string[] = [];
  if (o.mode === 'normalize') {
    parts.push(loudnormFilter(loudnessTarget(o.target), ctx.measured ?? undefined));
    // loudnorm works (and outputs) at 192 kHz: bring it back to the source rate, and pin
    // the channel layout it drops.
    parts.push(`aresample=${ctx.outputRate || ctx.sampleRate || 48000}`);
    parts.push(`aformat=channel_layouts=${ctx.channelLayout || 'stereo'}`);
  } else {
    const db = clampGainDb(o.gainDb);
    if (db !== 0) parts.push(`volume=${db}dB`);
    if (db > 0) parts.push(`alimiter=limit=${LIMITER_CEILING}:level=false`);
    if (ctx.outputRate && ctx.sampleRate !== ctx.outputRate) {
      parts.push(`aresample=${ctx.outputRate}`);
    }
  }
  if (o.fadeInSec > 0) parts.push(`afade=t=in:st=0:d=${o.fadeInSec}`);
  const dur = ctx.durationSec ?? 0;
  if (o.fadeOutSec > 0 && dur > o.fadeOutSec) {
    parts.push(`afade=t=out:st=${fx(dur - o.fadeOutSec)}:d=${o.fadeOutSec}`);
  }
  return parts.join(',');
}

/** True when a fade out was asked for but can't be placed (unknown or too short input). */
export function fadeOutSkipped(o: VolumeOptions, durationSec?: number): boolean {
  return o.fadeOutSec > 0 && !((durationSec ?? 0) > o.fadeOutSec);
}

/**
 * The full command. Audio: the first audio track only (drops cover art). Video: the first
 * video stream copied untouched plus the processed first audio track; tags are kept.
 */
export function buildVolumeArgs(
  inputPath: string,
  outputPath: string,
  o: VolumeOptions,
  out: VolumeOutput,
  ctx: FilterContext = {},
): string[] {
  const filter = buildVolumeFilter(o, { ...ctx, outputRate: out.sampleRate });
  const args = ['-hide_banner', '-nostdin', '-y', '-i', inputPath];
  if (out.kind === 'video') {
    // `?`: an "MP4" that only holds audio still works.
    args.push('-map', '0:v:0?', '-map', '0:a:0', '-c:v', 'copy');
  } else {
    args.push('-map', '0:a:0', '-vn');
  }
  args.push('-map_metadata', '0');
  if (filter) args.push('-af', filter);
  args.push(...out.audioArgs);
  if (out.mp4) args.push('-movflags', '+faststart');
  args.push(outputPath);
  return args;
}

/** A readable reason for a failed run. */
export function formatVolumeError(code: number, log: string): string {
  if (/matches no streams|does not contain any stream|Stream specifier ':a:0'/i.test(log)) {
    return 'This file has no sound track to change.';
  }
  if (/Unknown encoder|Encoder not found/i.test(log)) {
    return 'This format can’t be written by the bundled FFmpeg.';
  }
  const lines = log
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const detail = lines[lines.length - 1] ?? '';
  return detail ? `FFmpeg failed: ${detail}` : `FFmpeg failed (code ${code}).`;
}

/** Errors where retrying with the safe container/codec (`volumeOutput(…, true)`) may help. */
export function shouldRetryWithFallback(log: string): boolean {
  return /Unknown encoder|Encoder not found|codec not currently supported in container|Could not write header|not supported by|Invalid argument/i.test(
    log,
  );
}

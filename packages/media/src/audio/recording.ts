/**
 * Voice recorder logic shared by the app (expo-audio) and the website (MediaRecorder):
 * quality presets, file naming, the level meter scale and the web recording format.
 */

export type RecordingQualityId = 'voice' | 'standard' | 'high';

export const RECORDING_QUALITIES = [
  { id: 'voice', label: 'Voice', hint: 'Mono · 64 kbps', channels: 1, bitRate: 64_000 },
  { id: 'standard', label: 'Standard', hint: 'Mono · 128 kbps', channels: 1, bitRate: 128_000 },
  { id: 'high', label: 'High', hint: 'Stereo · 128 kbps', channels: 2, bitRate: 128_000 },
] as const satisfies readonly {
  id: RecordingQualityId;
  label: string;
  hint: string;
  channels: number;
  bitRate: number;
}[];

export function recordingQuality(id: RecordingQualityId) {
  return RECORDING_QUALITIES.find((q) => q.id === id) ?? RECORDING_QUALITIES[0];
}

// ---- Names ------------------------------------------------------------------------------

const pad = (n: number) => n.toString().padStart(2, '0');

/** "Recording 2026-12-03 14-05" (local time). */
export function defaultRecordingName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `Recording ${day} ${pad(date.getHours())}-${pad(date.getMinutes())}`;
}

/** Characters that aren't allowed in file names on common systems (plus control chars). */
const isUnsafeChar = (ch: string) => ch.charCodeAt(0) < 0x20 || '/\\:*?"<>|'.includes(ch);

/**
 * Makes a user-typed name safe as a file name (no extension). `ext` (".m4a") is dropped if
 * typed. Empty if nothing usable is left. Linear scans only: the input is user text.
 */
export function cleanBaseName(input: string, ext = ''): string {
  let name = input.trim();
  if (ext && name.toLowerCase().endsWith(ext.toLowerCase())) name = name.slice(0, -ext.length);
  let out = '';
  let lastSpace = false;
  for (const ch of name) {
    const space = isUnsafeChar(ch) || ch.trim() === '';
    if (space) {
      if (!lastSpace) out += ' ';
    } else {
      out += ch;
    }
    lastSpace = space;
  }
  let start = 0;
  while (start < out.length && (out[start] === '.' || out[start] === ' ')) start++;
  return out.slice(start).trim().slice(0, 80).trim();
}

/**
 * `base.ext`, or `base (2).ext`, `base (3).ext`… if taken. Compared case-insensitively since
 * some file systems are.
 */
export function uniqueFileName(base: string, taken: Iterable<string>, ext: string): string {
  const used = new Set(Array.from(taken, (n) => n.toLowerCase()));
  let candidate = `${base}${ext}`;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) {
    candidate = `${base} (${i})${ext}`;
  }
  return candidate;
}

/** "Recording 2026-12-03 14-05.m4a" -> "Recording 2026-12-03 14-05" */
export function stripExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

// ---- Level meter ------------------------------------------------------------------------

/** Recorder metering (dBFS, about -160..0) -> 0..1 for a level meter. */
export function meteringToLevel(db: number | undefined, floorDb = -60): number {
  if (db === undefined || !Number.isFinite(db)) return 0;
  return Math.min(1, Math.max(0, (db - floorDb) / -floorDb));
}

/** dBFS of a block of samples (-1..1), e.g. from an AnalyserNode. -Infinity for silence. */
export function samplesToDbfs(samples: ArrayLike<number>): number {
  if (samples.length === 0) return -Infinity;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / samples.length);
  return rms > 0 ? 20 * Math.log10(rms) : -Infinity;
}

// ---- Web recording format ---------------------------------------------------------------

export type RecordingFormat = { mimeType: string; ext: string };

/**
 * MediaRecorder formats in order of preference: Opus in WebM (Chrome, Firefox, Edge), then
 * AAC in MP4 (Safari). `mimeType: ''` means "let the browser choose".
 */
export const RECORDING_FORMATS: readonly RecordingFormat[] = [
  { mimeType: 'audio/webm;codecs=opus', ext: '.webm' },
  { mimeType: 'audio/mp4', ext: '.m4a' },
];

/** The first supported format, or the browser default (`mimeType: ''`, extension unknown). */
export function pickRecordingFormat(isTypeSupported: (mime: string) => boolean): RecordingFormat {
  for (const f of RECORDING_FORMATS) {
    try {
      if (isTypeSupported(f.mimeType)) return f;
    } catch {
      // Some browsers throw for unknown types; treat it as unsupported.
    }
  }
  return { mimeType: '', ext: '' };
}

/**
 * Extension for what a recorder actually produced (its Blob type), e.g. "audio/ogg;codecs=opus"
 * → ".ogg". Falls back to `.webm`, the most common default.
 */
export function extensionForMime(mime: string): string {
  const type = mime.split(';')[0].trim().toLowerCase();
  switch (type) {
    case 'audio/webm':
    case 'video/webm':
      return '.webm';
    case 'audio/mp4':
    case 'video/mp4':
    case 'audio/x-m4a':
    case 'audio/aac':
      return '.m4a';
    case 'audio/ogg':
      return '.ogg';
    case 'audio/wav':
    case 'audio/wave':
    case 'audio/x-wav':
      return '.wav';
    case 'audio/mpeg':
      return '.mp3';
    default:
      return '.webm';
  }
}

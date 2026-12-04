/**
 * Pure FFmpeg argument building for the audio cutter (no native imports — unit-testable).
 */

export type CutFormat = 'm4a' | 'mp3' | 'copy';
export type Bitrate = '128' | '192';

export type CutOptions = {
  startSec: number;
  lengthSec: number;
  /** Fade length in seconds; 0 = no fade. Ignored for stream copy. */
  fadeInSec: number;
  fadeOutSec: number;
  format: CutFormat;
  bitrate: Bitrate;
};

type Target = { ext: string; mime: string };

const ENCODED: Record<Exclude<CutFormat, 'copy'>, Target> = {
  m4a: { ext: '.m4a', mime: 'audio/mp4' },
  mp3: { ext: '.mp3', mime: 'audio/mpeg' },
};

/** Containers a stream copy can write into, keyed by source extension. */
const COPY_TARGETS: Record<string, Target> = {
  mp3: { ext: '.mp3', mime: 'audio/mpeg' },
  m4a: { ext: '.m4a', mime: 'audio/mp4' },
  aac: { ext: '.aac', mime: 'audio/aac' },
  wav: { ext: '.wav', mime: 'audio/wav' },
  flac: { ext: '.flac', mime: 'audio/flac' },
  ogg: { ext: '.ogg', mime: 'audio/ogg' },
  opus: { ext: '.opus', mime: 'audio/ogg' },
  // Phone videos almost always carry AAC, which fits an .m4a as-is.
  mp4: { ext: '.m4a', mime: 'audio/mp4' },
  m4v: { ext: '.m4a', mime: 'audio/mp4' },
  mov: { ext: '.m4a', mime: 'audio/mp4' },
  '3gp': { ext: '.m4a', mime: 'audio/mp4' },
};

/** Where a stream copy of `fileName` goes, or null when we can't copy it safely. */
export function copyTarget(fileName: string): Target | null {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return null;
  return COPY_TARGETS[fileName.slice(dot + 1).toLowerCase()] ?? null;
}

export function outputTarget(fileName: string, format: CutFormat): Target | null {
  return format === 'copy' ? copyTarget(fileName) : ENCODED[format];
}

/** `file:///a%20b.mp3` -> `/a b.mp3`. Throws for content:// and other non-local URIs. */
export function toLocalPath(uri: string): string {
  if (uri.startsWith('/')) return uri;
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(uri);
  if (!match || match[1].toLowerCase() !== 'file') {
    throw new Error(
      `Only local files can be cut (got ${match ? `${match[1]}://` : uri}). Pick the file again.`,
    );
  }
  return decodeURIComponent(uri.replace(/^file:\/\//i, ''));
}

const sec = (n: number) => Math.max(0, n).toFixed(3);

/** Fades never overlap: each is capped at half the clip. */
export function clampFade(fadeSec: number, lengthSec: number): number {
  return Math.max(0, Math.min(fadeSec, lengthSec / 2));
}

export function buildCutArgs(inputPath: string, outputPath: string, o: CutOptions): string[] {
  const args = [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-ss',
    sec(o.startSec),
    '-t',
    sec(o.lengthSec),
    '-i',
    inputPath,
    // Audio only: drops video, cover art, subtitles and data tracks.
    '-vn',
    '-sn',
    '-dn',
  ];

  if (o.format === 'copy') {
    args.push('-c:a', 'copy');
  } else {
    const fadeIn = clampFade(o.fadeInSec, o.lengthSec);
    const fadeOut = clampFade(o.fadeOutSec, o.lengthSec);
    const filters: string[] = [];
    if (fadeIn > 0) filters.push(`afade=t=in:st=0:d=${sec(fadeIn)}`);
    if (fadeOut > 0) {
      filters.push(`afade=t=out:st=${sec(o.lengthSec - fadeOut)}:d=${sec(fadeOut)}`);
    }
    if (filters.length > 0) args.push('-af', filters.join(','));
    args.push('-c:a', o.format === 'mp3' ? 'libmp3lame' : 'aac', '-b:a', `${o.bitrate}k`);
    if (o.format === 'm4a') args.push('-movflags', '+faststart');
  }

  args.push(outputPath);
  return args;
}

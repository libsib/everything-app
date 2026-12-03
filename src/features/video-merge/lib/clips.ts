export type Clip = {
  id: string;
  uri: string;
  name: string;
  size: number;
  /** 0 until known. */
  durationMs: number;
  /** Displayed size; 0 until known. */
  width: number;
  height: number;
  /** null until known. */
  hasAudio: boolean | null;
};

export const MIN_CLIPS = 2;
export const MAX_CLIPS = 20;

export type Resolution = 'match' | '720' | '1080';

export const RESOLUTIONS: readonly { value: Resolution; label: string }[] = [
  { value: 'match', label: 'Match first' },
  { value: '720', label: '720p' },
  { value: '1080', label: '1080p' },
];

/** Used when the first clip's size isn't known yet. */
const FALLBACK = { width: 1280, height: 720 };
/** Most phone H.264 encoders top out at 4K. */
const MAX_LONG_SIDE = 3840;

/** Rounds to the nearest even number (H.264 needs even dimensions), at least 2. */
export function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

/**
 * Output frame for the merged video. The first clip sets the aspect ratio and orientation;
 * every clip is then scaled to fit inside this frame and padded, never stretched.
 * 720p / 1080p set the short side, "match" keeps the first clip's size (capped at 4K).
 */
export function outputSize(
  first: { width: number; height: number } | undefined,
  resolution: Resolution,
): { width: number; height: number } {
  const src = first && first.width > 0 && first.height > 0 ? first : FALLBACK;
  const scale =
    resolution === 'match'
      ? Math.min(1, MAX_LONG_SIDE / Math.max(src.width, src.height))
      : Number(resolution) / Math.min(src.width, src.height);
  return { width: even(src.width * scale), height: even(src.height * scale) };
}

/** Sum of clip durations, and whether every duration is known. */
export function totalDuration(clips: readonly Clip[]): { ms: number; complete: boolean } {
  return {
    ms: clips.reduce((sum, c) => sum + c.durationMs, 0),
    complete: clips.every((c) => c.durationMs > 0),
  };
}

/** Keep an audio track only if asked to and at least one clip might have sound. */
export function shouldKeepAudio(clips: readonly Clip[], keepAudio: boolean): boolean {
  return keepAudio && clips.some((c) => c.hasAudio !== false);
}

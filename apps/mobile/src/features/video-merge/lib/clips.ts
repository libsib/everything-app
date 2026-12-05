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

// The frame maths is shared with the website's FFmpeg merge.
export {
  even,
  MAX_CLIPS,
  MIN_CLIPS,
  outputSize,
  RESOLUTIONS,
  type Resolution,
} from '@everything/media/video/merge';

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

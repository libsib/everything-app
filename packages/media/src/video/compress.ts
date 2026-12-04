export type PresetId = 'small' | 'balanced' | 'high';

export type Preset = {
  id: PresetId;
  label: string;
  hint: string;
  /** Longest edge in px (the engine keeps aspect ratio). */
  maxSize: number;
  /** Target video bitrate in bits/s. */
  videoBitrate: number;
};

export const PRESETS: readonly Preset[] = [
  {
    id: 'small',
    label: 'Small',
    hint: '480p · for chat apps',
    maxSize: 854,
    videoBitrate: 900_000,
  },
  {
    id: 'balanced',
    label: 'Balanced',
    hint: '720p · good quality',
    maxSize: 1280,
    videoBitrate: 2_000_000,
  },
  {
    id: 'high',
    label: 'High',
    hint: '1080p · near original',
    maxSize: 1920,
    videoBitrate: 4_500_000,
  },
];

export const DEFAULT_PRESET: PresetId = 'balanced';

const AUDIO_BITRATE_ESTIMATE = 128_000;

/** Rough output size: (video + audio bitrate) × duration. Capped at the input size. */
export function estimateOutputBytes(
  preset: Preset,
  durationMs: number,
  inputBytes: number,
): number {
  const bytes = ((preset.videoBitrate + AUDIO_BITRATE_ESTIMATE) * (durationMs / 1000)) / 8;
  return inputBytes > 0 ? Math.min(bytes, inputBytes) : bytes;
}

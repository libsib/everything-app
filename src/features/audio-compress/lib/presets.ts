export type AudioPresetId = 'low' | 'medium' | 'high';

export type AudioPreset = {
  id: AudioPresetId;
  label: string;
  hint: string;
  quality: AudioPresetId;
  bitrate: number;
};

export const AUDIO_PRESETS: readonly AudioPreset[] = [
  { id: 'low', label: 'Voice', hint: '64 kbps · Smallest', quality: 'low', bitrate: 64_000 },
  {
    id: 'medium',
    label: 'Balanced',
    hint: '128 kbps · Recommended',
    quality: 'medium',
    bitrate: 128_000,
  },
  { id: 'high', label: 'High', hint: '192 kbps · Best quality', quality: 'high', bitrate: 192_000 },
];

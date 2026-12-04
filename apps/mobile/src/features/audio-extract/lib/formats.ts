export type AudioFormat = 'm4a' | 'wav';

export const FORMAT_META: Record<AudioFormat, { mimeType: string; ext: string }> = {
  m4a: { mimeType: 'audio/mp4', ext: '.m4a' },
  wav: { mimeType: 'audio/wav', ext: '.wav' },
};

export const FORMAT_OPTIONS = [
  { value: 'm4a', label: 'M4A (AAC)', hint: 'Small · Fast' },
  { value: 'wav', label: 'WAV', hint: 'Uncompressed' },
] as const satisfies readonly { value: AudioFormat; label: string; hint: string }[];

import { AudioQuality, IOSOutputFormat, RecordingPresets, type RecordingOptions } from 'expo-audio';

export type QualityId = 'voice' | 'standard' | 'high';

type Quality = { id: QualityId; label: string; hint: string; options: RecordingOptions };

/** All presets record AAC into an .m4a container, with metering for the level meter. */
function aac(channels: number, bitRate: number, iosQuality: AudioQuality): RecordingOptions {
  return {
    extension: '.m4a',
    sampleRate: 44100,
    numberOfChannels: channels,
    bitRate,
    isMeteringEnabled: true,
    android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
    ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: iosQuality },
    web: { mimeType: 'audio/webm', bitsPerSecond: bitRate },
  };
}

export const QUALITIES: readonly Quality[] = [
  {
    id: 'voice',
    label: 'Voice',
    hint: 'Mono · 64 kbps',
    options: aac(1, 64000, AudioQuality.MEDIUM),
  },
  {
    id: 'standard',
    label: 'Standard',
    hint: 'Mono · 128 kbps',
    options: aac(1, 128000, AudioQuality.HIGH),
  },
  {
    id: 'high',
    label: 'High',
    hint: 'Stereo · 128 kbps',
    options: { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true },
  },
];

export function qualityOptions(id: QualityId): RecordingOptions {
  return (QUALITIES.find((q) => q.id === id) ?? QUALITIES[0]).options;
}

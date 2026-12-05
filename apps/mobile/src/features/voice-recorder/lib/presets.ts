import { RECORDING_QUALITIES, type RecordingQualityId } from '@everything/media/audio/recording';
import { AudioQuality, IOSOutputFormat, RecordingPresets, type RecordingOptions } from 'expo-audio';

export type QualityId = RecordingQualityId;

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

/** The shared presets (labels, channels, bitrate; also used by the website) as expo-audio options. */
export const QUALITIES: readonly Quality[] = RECORDING_QUALITIES.map((q) => ({
  id: q.id,
  label: q.label,
  hint: q.hint,
  options:
    q.id === 'high'
      ? { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true }
      : aac(q.channels, q.bitRate, q.id === 'voice' ? AudioQuality.MEDIUM : AudioQuality.HIGH),
}));

export function qualityOptions(id: QualityId): RecordingOptions {
  return (QUALITIES.find((q) => q.id === id) ?? QUALITIES[0]).options;
}

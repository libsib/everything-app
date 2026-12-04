import { StyleSheet, Switch, View } from 'react-native';

import { Card, Segmented, Text } from '@/core/ui';
import {
  availableFormats,
  BITRATES,
  FORMATS,
  type AudioFormat,
  type Bitrate,
  type EncodeOptions,
  type OggCodec,
} from '@everything/media/ffmpeg/audio-convert';

type Props = {
  value: EncodeOptions;
  onChange: (next: EncodeOptions) => void;
  /** undefined while the FFmpeg build is still being checked. */
  oggCodec: OggCodec | null | undefined;
  disabled?: boolean;
};

export function EncodeOptionsCard({ value, onChange, oggCodec, disabled }: Props) {
  const formats = availableFormats(oggCodec ?? null).map((f) => ({
    value: f,
    label: FORMATS[f].label,
  }));
  const lossy = FORMATS[value.format].lossy;

  return (
    <Card>
      <Text variant="heading">Output format</Text>
      <Segmented<AudioFormat>
        options={formats}
        value={value.format}
        onChange={(format) => onChange({ ...value, format })}
        disabled={disabled}
      />
      {lossy ? (
        <>
          <Text muted>Bitrate (kbps)</Text>
          <Segmented<Bitrate>
            options={BITRATES}
            value={value.bitrate}
            onChange={(bitrate) => onChange({ ...value, bitrate })}
            disabled={disabled}
          />
        </>
      ) : (
        <Text variant="caption" muted>
          WAV is uncompressed 16-bit PCM: best quality, large files.
        </Text>
      )}
      <View style={styles.between}>
        <Text>Mono</Text>
        <Switch
          value={value.mono}
          onValueChange={(mono) => onChange({ ...value, mono })}
          disabled={disabled}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});

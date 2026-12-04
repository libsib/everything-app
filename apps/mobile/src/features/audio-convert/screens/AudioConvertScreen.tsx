import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { parseSharedFiles, toPickedFiles } from '@/core/media';
import { Card, Screen, Segmented, spacing, Text, useTheme } from '@/core/ui';
import {
  availableFormats,
  type EncodeOptions,
  type OggCodec,
} from '@everything/media/ffmpeg/audio-convert';

import { ConvertPanel } from '../components/ConvertPanel';
import { EncodeOptionsCard } from '../components/EncodeOptionsCard';
import { MergePanel } from '../components/MergePanel';
import { toAudioItems } from '../hooks/useAudioItems';
import { AUDIO_CONVERT_SUPPORTED, detectOggCodec } from '../lib/engine';
import { manifest } from '../manifest';

type Mode = 'convert' | 'merge';

const MODES: readonly { value: Mode; label: string }[] = [
  { value: 'convert', label: 'Convert' },
  { value: 'merge', label: 'Merge' },
];

export function AudioConvertScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initial] = useState(() => toAudioItems(toPickedFiles(parseSharedFiles(shared))));
  const [mode, setMode] = useState<Mode>('convert');
  const [busy, setBusy] = useState(false);
  const [oggCodec, setOggCodec] = useState<OggCodec | null | undefined>(undefined);
  const [options, setOptions] = useState<EncodeOptions>({
    format: 'mp3',
    bitrate: '192',
    mono: false,
    oggCodec: null,
  });

  // Ask the bundled FFmpeg which OGG encoder it has; OGG stays hidden until confirmed.
  useEffect(() => {
    if (!AUDIO_CONVERT_SUPPORTED) return;
    let active = true;
    detectOggCodec().then((codec) => {
      if (!active) return;
      setOggCodec(codec);
      setOptions((o) => ({
        ...o,
        oggCodec: codec,
        format: availableFormats(codec).includes(o.format) ? o.format : 'mp3',
      }));
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {!AUDIO_CONVERT_SUPPORTED && (
        <Card>
          <Text style={{ color: t.danger }}>
            Audio converter is only available on Android for now.
          </Text>
        </Card>
      )}

      <Segmented options={MODES} value={mode} onChange={setMode} disabled={busy} />

      <EncodeOptionsCard
        value={options}
        onChange={setOptions}
        oggCodec={oggCodec}
        disabled={busy}
      />

      {/* Both stay mounted so switching modes keeps each list and result. */}
      <View style={[styles.panel, mode !== 'convert' && styles.hidden]}>
        <ConvertPanel initial={initial} options={options} busy={busy} onBusyChange={setBusy} />
      </View>
      <View style={[styles.panel, mode !== 'merge' && styles.hidden]}>
        <MergePanel initial={initial} options={options} busy={busy} onBusyChange={setBusy} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.md },
  hidden: { display: 'none' },
});

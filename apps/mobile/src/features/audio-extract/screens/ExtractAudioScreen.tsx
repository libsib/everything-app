import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { parseSharedFiles, toPickedVideo } from '@/core/media';

import {
  Button,
  Card,
  OutputCard,
  ProgressBar,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes, formatDuration } from '@/core/utils/format';

import { useAudioExtraction } from '../hooks/useAudioExtraction';
import { FORMAT_META, FORMAT_OPTIONS, type AudioFormat } from '../lib/formats';
import { manifest } from '../manifest';

export function ExtractAudioScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialInput] = useState(() => {
    const first = parseSharedFiles(shared)[0];
    return first ? toPickedVideo(first) : null;
  });
  const { state, pickFromGallery, pickFromFiles, start, cancel, resetResult } =
    useAudioExtraction(initialInput);
  const [format, setFormat] = useState<AudioFormat>('m4a');
  const busy = state.status === 'extracting';

  const onFormatChange = (next: AudioFormat) => {
    setFormat(next);
    resetResult();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {state.status === 'idle' ? (
        <Card>
          <Text muted>
            Pick a video from your library or files to save its audio track on-device.
          </Text>
          <Button label="Choose from library" onPress={pickFromGallery} />
          <Button label="Browse video file" variant="secondary" onPress={pickFromFiles} />
        </Card>
      ) : (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {state.input.name}
            </Text>
            <Text muted>
              {formatBytes(state.input.size)}
              {state.input.width && state.input.height
                ? ` · ${state.input.width}×${state.input.height}`
                : ''}
              {state.input.durationMs ? ` · ${formatDuration(state.input.durationMs)}` : ''}
            </Text>
          </Card>

          <Text variant="heading">Output format</Text>
          <Segmented
            options={FORMAT_OPTIONS}
            value={format}
            onChange={onFormatChange}
            disabled={busy}
          />

          {busy ? (
            <Card>
              <Text>Extracting audio… {Math.round(state.progress * 100)}%</Text>
              <ProgressBar progress={state.progress} />
              <Text variant="caption" muted>
                Keep the app open until it finishes.
              </Text>
              <Button label="Cancel" variant="danger" onPress={cancel} />
            </Card>
          ) : (
            <Button label={`Extract ${format.toUpperCase()}`} onPress={() => start(format)} />
          )}

          {state.status === 'done' && (
            <OutputCard
              title="Audio extracted"
              subtitle={`${state.output.method === 'copy' ? 'Lossless copy' : 'Converted'} · ${formatDuration(state.output.durationMs)}`}
              files={[state.output.file]}
              mimeType={FORMAT_META[state.output.format].mimeType}
            />
          )}

          {state.status === 'error' && (
            <Card>
              <Text style={{ color: t.danger }}>{state.message}</Text>
            </Card>
          )}

          {!busy && (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Button label="Library" variant="secondary" onPress={pickFromGallery} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="Files" variant="secondary" onPress={pickFromFiles} />
              </View>
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

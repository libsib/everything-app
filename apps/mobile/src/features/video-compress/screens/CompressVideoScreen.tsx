import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { parseSharedFiles, toPickedVideo } from '@/core/media';
import { DEFAULT_PRESET, PRESETS, type PresetId } from '@everything/media/video/compress';

import { PresetPicker } from '../components/PresetPicker';
import { ResultCard } from '../components/ResultCard';
import { VideoSummary } from '../components/VideoSummary';
import { useVideoCompression } from '../hooks/useVideoCompression';
import { manifest } from '../manifest';
import { Button, Card, ProgressBar, Screen, Text, useTheme } from '../ui';

export function CompressVideoScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialInput] = useState(() => {
    const first = parseSharedFiles(shared)[0];
    return first ? toPickedVideo(first) : null;
  });
  const { state, pick, start, cancel } = useVideoCompression(initialInput);
  const [presetId, setPresetId] = useState<PresetId>(DEFAULT_PRESET);
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[1];

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {state.status === 'idle' ? (
        <Card>
          <Text muted>Pick a video to shrink it. Everything stays on your phone.</Text>
          <Button label="Choose video" onPress={pick} />
        </Card>
      ) : (
        <>
          <VideoSummary video={state.input} />

          <Text variant="heading">Quality</Text>
          <PresetPicker
            value={presetId}
            onChange={setPresetId}
            durationMs={state.input.durationMs}
            inputBytes={state.input.size}
            disabled={state.status === 'compressing'}
          />

          {state.status === 'compressing' ? (
            <Card>
              <Text>Compressing… {Math.round(state.progress * 100)}%</Text>
              <ProgressBar progress={state.progress} />
              <Text variant="caption" muted>
                Keep the app open until it finishes.
              </Text>
              <Button label="Cancel" variant="danger" onPress={cancel} />
            </Card>
          ) : (
            <Button label="Compress" onPress={() => start(preset)} />
          )}

          {state.status === 'done' && (
            <ResultCard
              inputSize={state.input.size}
              outputUri={state.output.uri}
              outputSize={state.output.size}
            />
          )}

          {state.status === 'no-gain' && (
            <Card>
              <Text>
                This video is already well compressed at this quality. Try a smaller preset.
              </Text>
            </Card>
          )}

          {state.status === 'error' && (
            <Card>
              <Text style={{ color: t.danger }}>{state.message}</Text>
            </Card>
          )}

          {state.status !== 'compressing' && (
            <Button label="Pick another video" variant="secondary" onPress={pick} />
          )}
        </>
      )}
    </Screen>
  );
}

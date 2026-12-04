import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { parseSharedFiles, pickAudioFile, toPickedFiles, type PickedFile } from '@/core/media';
import { Button, Card, OutputCard, Screen, Segmented, spacing, Text, useTheme } from '@/core/ui';
import { useTask } from '@/core/utils/useTask';
import { AUDIO_PRESETS, type AudioPresetId } from '@everything/media/audio/compress';
import { formatBytes, percentSaved } from '@everything/shared';

import { compressAudio, type AudioCompressResult } from '../lib/engine';
import { manifest } from '../manifest';

export function CompressAudioScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [file, setFile] = useState<PickedFile | null>(
    () => toPickedFiles(parseSharedFiles(shared))[0] ?? null,
  );
  const [presetId, setPresetId] = useState<AudioPresetId>('medium');
  const task = useTask<AudioCompressResult>();
  const busy = task.state.status === 'running';

  const preset = AUDIO_PRESETS.find((p) => p.id === presetId) ?? AUDIO_PRESETS[1];

  const choose = async () => {
    const picked = await pickAudioFile();
    if (!picked) return;
    setFile(picked);
    task.reset();
  };

  const result = task.state.status === 'done' ? task.state.result : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>Pick an audio file (MP3, M4A, WAV…) to shrink its size on-device.</Text>

      <Button
        label={file ? 'Choose another audio file' : 'Choose audio file'}
        variant={file ? 'secondary' : 'primary'}
        onPress={choose}
        disabled={busy}
      />

      {file && (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {file.name}
            </Text>
            <Text muted>{formatBytes(file.size)}</Text>
          </Card>

          <Text variant="heading">Quality</Text>
          <Segmented
            options={AUDIO_PRESETS.map((p) => ({ value: p.id, label: p.label, hint: p.hint }))}
            value={presetId}
            onChange={(id) => {
              setPresetId(id);
              task.reset();
            }}
            disabled={busy}
          />

          <Button
            label="Compress audio"
            loading={busy}
            onPress={() => task.run(() => compressAudio(file, preset))}
          />
        </>
      )}

      {busy && (
        <View style={{ alignItems: 'center', padding: spacing.md, gap: spacing.sm }}>
          <ActivityIndicator />
          <Text muted>Compressing audio…</Text>
        </View>
      )}

      {result?.output && file && (
        <OutputCard
          title={`${percentSaved(file.size, result.output.size)}% smaller`}
          subtitle={`${formatBytes(file.size)} → ${formatBytes(result.output.size)}`}
          files={[result.output]}
          mimeType={result.mimeType}
        />
      )}

      {result && !result.output && (
        <Card>
          <Text>
            Could not make this audio file smaller at this quality. Try &quot;Voice&quot;.
          </Text>
        </Card>
      )}

      {task.state.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{task.state.message}</Text>
        </Card>
      )}
    </Screen>
  );
}

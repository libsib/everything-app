import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';

import { saveToFolder, shareFile } from '@/core/media';
import { Button, Card, Screen, Segmented, spacing, Text, useTheme } from '@/core/ui';
import { formatTimestamp } from '@/core/utils/format';

import { LevelMeter } from '../components/LevelMeter';
import { RecordControls } from '../components/RecordControls';
import { RecordingRow } from '../components/RecordingRow';
import { usePlayback } from '../hooks/usePlayback';
import { useRecordings } from '../hooks/useRecordings';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type { Recording } from '../lib/catalog';
import { QUALITIES, type QualityId } from '../lib/presets';
import { RECORDING_MIME } from '../lib/storage';
import { manifest } from '../manifest';

const PHASE_LABEL = {
  idle: 'Tap the mic to start',
  recording: 'Recording…',
  paused: 'Paused',
  saving: 'Saving…',
} as const;

const fail = (what: string) => (e: unknown) =>
  Alert.alert(`Could not ${what}`, e instanceof Error ? e.message : String(e));

export function VoiceRecorderScreen() {
  const t = useTheme();
  const [quality, setQuality] = useState<QualityId>('voice');
  const { recordings, refresh, rename, remove } = useRecordings();
  const playback = usePlayback();
  const recorder = useVoiceRecorder(quality, refresh);
  const busy = recorder.phase !== 'idle';

  const startRecording = () => {
    playback.stop();
    recorder.start();
  };

  const onSave = async (item: Recording) => {
    try {
      await saveToFolder(item, RECORDING_MIME);
    } catch (e) {
      // Closing the folder picker without choosing is not an error worth showing.
      if (!(e instanceof Error && /cancel/i.test(e.message))) fail('save')(e);
    }
  };

  const onRename = (item: Recording, name: string) => {
    if (playback.currentUri === item.uri) playback.stop();
    rename(item, name);
  };

  const onDelete = (item: Recording) =>
    Alert.alert('Delete recording?', `"${item.name}" will be permanently deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (playback.currentUri === item.uri) playback.stop();
          try {
            remove(item);
          } catch (e) {
            fail('delete')(e);
          }
        },
      },
    ]);

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Card style={styles.recorder}>
        <Text style={[styles.time, { color: recorder.phase === 'recording' ? t.danger : t.text }]}>
          {formatTimestamp(recorder.elapsedMs)}
        </Text>
        <Text muted>{PHASE_LABEL[recorder.phase]}</Text>
        <LevelMeter level={recorder.level} color={busy ? t.danger : t.border} />
        <RecordControls
          phase={recorder.phase}
          onRecord={startRecording}
          onPause={recorder.pause}
          onResume={recorder.resume}
          onStop={recorder.stop}
        />
        <Text variant="caption" muted style={{ textAlign: 'center' }}>
          Keep the app open while recording.
        </Text>
      </Card>

      {recorder.permissionDenied && (
        <Card>
          <Text>
            Everything needs microphone access to record. Allow it in Settings, then try again.
          </Text>
          <Button
            label="Open settings"
            icon="cog-outline"
            variant="secondary"
            onPress={() => Linking.openSettings()}
          />
        </Card>
      )}

      {recorder.error && (
        <Card>
          <Text style={{ color: t.danger }}>{recorder.error}</Text>
        </Card>
      )}

      <Text variant="heading">Quality</Text>
      <Segmented
        options={QUALITIES.map((q) => ({ value: q.id, label: q.label, hint: q.hint }))}
        value={quality}
        onChange={setQuality}
        disabled={busy}
      />

      <Text variant="heading">Recordings</Text>
      {recordings.length === 0 ? (
        <Text muted>No recordings yet. They are saved on this device until you delete them.</Text>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {recordings.map((item) => {
            const active = playback.currentUri === item.uri;
            return (
              <RecordingRow
                key={item.uri}
                item={item}
                active={active}
                playing={active && playback.playing}
                positionMs={active ? playback.positionMs : 0}
                playerDurationMs={active ? playback.durationMs : 0}
                disabled={busy}
                onTogglePlay={() => playback.toggle(item.uri).catch(fail('play'))}
                onRename={(name) => onRename(item, name)}
                onShare={() => shareFile(item.uri, RECORDING_MIME).catch(fail('share'))}
                onSave={() => onSave(item)}
                onDelete={() => onDelete(item)}
              />
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  recorder: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
  time: { fontSize: 44, lineHeight: 52, fontWeight: '300', fontVariant: ['tabular-nums'] },
});

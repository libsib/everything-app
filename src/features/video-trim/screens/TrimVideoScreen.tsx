import { Stack, useLocalSearchParams } from 'expo-router';
import { VideoView } from 'expo-video';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { parseSharedFiles, saveVideoToGallery, toPickedVideo, VIDEO_MIME } from '@/core/media';
import {
  Button,
  Card,
  Icon,
  OutputCard,
  ProgressBar,
  radius,
  Screen,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes, formatDuration } from '@/core/utils/format';

import { TimelineTrimmer } from '../components/TimelineTrimmer';
import { useClipPlayer } from '../hooks/useClipPlayer';
import { useVideoTrim } from '../hooks/useVideoTrim';
import { manifest } from '../manifest';

export function TrimVideoScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialInput] = useState(() => {
    const first = parseSharedFiles(shared)[0];
    return first ? toPickedVideo(first) : null;
  });
  const {
    state,
    durationMs,
    startMs,
    endMs,
    thumbs,
    includeAudio,
    syncDuration,
    updateStart,
    updateEnd,
    toggleAudio,
    pickFromGallery,
    pickFromFiles,
    start,
    cancel,
  } = useVideoTrim(initialInput);

  const [loopClip, setLoopClip] = useState(true);
  const [savedUri, setSavedUri] = useState<string | null>(null);
  const [savingGallery, setSavingGallery] = useState(false);

  const sourceUri = state.status === 'idle' ? null : state.input.uri;
  const busy = state.status === 'trimming';
  const savedToGallery = state.status === 'done' && savedUri === state.output.file.uri;

  const { player, isPlaying, currentTimeMs, seekTo, togglePlay, pause, setMuted } = useClipPlayer({
    sourceUri,
    startMs,
    endMs,
    loopClip,
    muted: !includeAudio,
    onDuration: syncDuration,
  });

  const onSaveGallery = async (uri: string) => {
    setSavingGallery(true);
    try {
      const ok = await saveVideoToGallery(uri);
      if (ok) setSavedUri(uri);
      else Alert.alert('Permission needed', 'Allow access to save videos to your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {state.status === 'idle' ? (
        <Card>
          <Text muted>Pick a video and drag the timeline handles to cut a clip on-device.</Text>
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
              {durationMs > 0 ? ` · ${formatDuration(durationMs)}` : ''}
            </Text>
          </Card>

          <View style={[styles.playerWrap, { borderColor: t.border }]}>
            <VideoView
              style={styles.video}
              player={player}
              contentFit="contain"
              nativeControls={false}
            />
          </View>

          <View style={styles.controlsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isPlaying ? 'Pause preview' : 'Play selection'}
              onPress={togglePlay}
              style={({ pressed }) => [
                styles.controlChip,
                {
                  backgroundColor: t.accent,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Icon name={isPlaying ? 'pause' : 'play'} size={18} color={t.accentText} />
              <Text style={{ color: t.accentText, fontWeight: '600' }}>
                {isPlaying ? 'Pause' : 'Preview clip'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle loop selection"
              onPress={() => setLoopClip((v) => !v)}
              style={({ pressed }) => [
                styles.controlChip,
                {
                  backgroundColor: t.card,
                  borderColor: loopClip ? t.accent : t.border,
                  borderWidth: 1,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Icon name="repeat" size={18} color={loopClip ? t.accent : t.muted} />
              <Text style={{ color: loopClip ? t.accent : t.muted }}>Loop</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle audio"
              disabled={busy}
              onPress={() => {
                setMuted(includeAudio);
                toggleAudio();
              }}
              style={({ pressed }) => [
                styles.controlChip,
                {
                  backgroundColor: t.card,
                  borderColor: includeAudio ? t.border : t.accent,
                  borderWidth: 1,
                  opacity: busy ? 0.4 : pressed ? 0.75 : 1,
                },
              ]}
            >
              <Icon
                name={includeAudio ? 'volume-high' : 'volume-off'}
                size={18}
                color={includeAudio ? t.text : t.accent}
              />
              <Text style={{ color: includeAudio ? t.text : t.accent }}>
                {includeAudio ? 'Audio on' : 'Muted'}
              </Text>
            </Pressable>
          </View>

          <TimelineTrimmer
            durationMs={durationMs}
            startMs={startMs}
            endMs={endMs}
            currentTimeMs={currentTimeMs}
            thumbs={thumbs}
            disabled={busy || durationMs <= 0}
            onChangeStart={updateStart}
            onChangeEnd={updateEnd}
            onSeek={seekTo}
          />

          {busy ? (
            <Card>
              <Text>Cutting clip… {Math.round(state.progress * 100)}%</Text>
              <ProgressBar progress={state.progress} />
              <Text variant="caption" muted>
                Keep the app open until it finishes.
              </Text>
              <Button label="Cancel" variant="danger" onPress={cancel} />
            </Card>
          ) : (
            <Button
              label="Cut & export clip"
              disabled={durationMs <= 0 || endMs <= startMs}
              onPress={() => {
                pause();
                start();
              }}
            />
          )}

          {state.status === 'done' && (
            <>
              <OutputCard
                title="Clip ready"
                subtitle={`${formatDuration(state.output.durationMs)} · ${includeAudio ? 'With audio' : 'Muted'}`}
                files={[state.output.file]}
                mimeType={VIDEO_MIME}
              />
              <Button
                label={savedToGallery ? 'Saved to gallery' : 'Save to gallery'}
                variant="secondary"
                loading={savingGallery}
                disabled={savedToGallery}
                onPress={() => onSaveGallery(state.output.file.uri)}
              />
            </>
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

const styles = StyleSheet.create({
  playerWrap: {
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#000000',
    height: 220,
  },
  video: { width: '100%', height: '100%' },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  controlChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 4,
    borderRadius: radius.md,
  },
});

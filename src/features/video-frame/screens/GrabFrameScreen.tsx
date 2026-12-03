import { Stack, useLocalSearchParams } from 'expo-router';
import { VideoView } from 'expo-video';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';

import { IMAGE_MIME, parseSharedFiles, saveImageToGallery, toPickedVideo } from '@/core/media';
import {
  Button,
  Card,
  Icon,
  OutputCard,
  radius,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes, formatDuration, formatTimestamp } from '@/core/utils/format';

import { SeekBar } from '../components/SeekBar';
import { useFramePlayer } from '../hooks/useFramePlayer';
import { useVideoFrame } from '../hooks/useVideoFrame';
import type { FrameFormat } from '../lib/engine';
import { manifest } from '../manifest';

const FORMATS = [
  { value: 'jpeg', label: 'JPEG', hint: 'High quality' },
  { value: 'png', label: 'PNG', hint: 'Lossless' },
] as const satisfies readonly { value: FrameFormat; label: string; hint: string }[];

const NUDGES = [
  { label: '−1s', deltaMs: -1000 },
  { label: '−0.1s', deltaMs: -100 },
  { label: '+0.1s', deltaMs: 100 },
  { label: '+1s', deltaMs: 1000 },
] as const;

export function GrabFrameScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialInput] = useState(() => {
    const first = parseSharedFiles(shared)[0];
    return first ? toPickedVideo(first) : null;
  });
  const {
    input,
    durationMs,
    format,
    setFormat,
    frames,
    grabbing,
    error,
    syncDuration,
    pickFromGallery,
    pickFromFiles,
    grab,
    removeFrame,
  } = useVideoFrame(initialInput);

  const { player, isPlaying, positionMs, seekTo, togglePlay, freeze } = useFramePlayer({
    sourceUri: input?.uri ?? null,
    onDuration: syncDuration,
  });

  const [savedToGallery, setSavedToGallery] = useState<Record<string, boolean>>({});
  const [savingUri, setSavingUri] = useState<string | null>(null);

  const clampSeek = (ms: number) =>
    seekTo(durationMs > 0 ? Math.min(durationMs, Math.max(0, ms)) : Math.max(0, ms));

  const onGrab = () => grab(freeze());

  const onSaveGallery = async (uri: string) => {
    setSavingUri(uri);
    try {
      const ok = await saveImageToGallery(uri);
      if (ok) setSavedToGallery((s) => ({ ...s, [uri]: true }));
      else Alert.alert('Permission needed', 'Allow access to save images to your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingUri(null);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {!input ? (
        <Card>
          <Text muted>
            Pick a video, scrub to the moment you want, and save that frame as a full-resolution
            image.
          </Text>
          <Button label="Choose from library" onPress={pickFromGallery} />
          <Button label="Browse video file" variant="secondary" onPress={pickFromFiles} />
        </Card>
      ) : (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {input.name}
            </Text>
            <Text muted>
              {formatBytes(input.size)}
              {input.width && input.height ? ` · ${input.width}×${input.height}` : ''}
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

          <Card>
            <View style={styles.timeRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
                onPress={togglePlay}
                style={({ pressed }) => [
                  styles.playButton,
                  { backgroundColor: t.accent, opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <Icon name={isPlaying ? 'pause' : 'play'} size={22} color={t.accentText} />
              </Pressable>
              <Text variant="heading" style={styles.timeText}>
                {formatTimestamp(positionMs)}
              </Text>
              <Text muted>/ {formatTimestamp(durationMs)}</Text>
            </View>

            <SeekBar
              durationMs={durationMs}
              positionMs={positionMs}
              disabled={durationMs <= 0}
              onSeek={seekTo}
            />

            <View style={styles.nudgeRow}>
              {NUDGES.map((n) => (
                <Pressable
                  key={n.label}
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${n.label}`}
                  disabled={isPlaying}
                  onPress={() => clampSeek(positionMs + n.deltaMs)}
                  style={({ pressed }) => [
                    styles.nudge,
                    {
                      backgroundColor: t.surface,
                      borderColor: t.border,
                      opacity: isPlaying ? 0.4 : pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text style={{ fontWeight: '600' }}>{n.label}</Text>
                </Pressable>
              ))}
            </View>
          </Card>

          <Segmented options={FORMATS} value={format} onChange={setFormat} disabled={grabbing} />

          <Button
            label={`Grab frame at ${formatTimestamp(positionMs)}`}
            icon="camera-iris"
            loading={grabbing}
            disabled={grabbing}
            onPress={onGrab}
          />

          {error && (
            <Card>
              <Text style={{ color: t.danger }}>{error}</Text>
            </Card>
          )}

          {frames.map((frame) => (
            <View key={frame.file.uri} style={styles.frame}>
              <Image
                source={{ uri: frame.file.uri }}
                style={[
                  styles.preview,
                  {
                    aspectRatio: frame.height > 0 ? frame.width / frame.height : 16 / 9,
                    borderColor: t.border,
                  },
                ]}
                resizeMode="contain"
              />
              <OutputCard
                title={`Frame at ${formatTimestamp(frame.timeMs)}`}
                subtitle={`${frame.width}×${frame.height} · ${frame.format.toUpperCase()}`}
                files={[frame.file]}
                mimeType={IMAGE_MIME[frame.format]}
              />
              <View style={styles.frameActions}>
                <View style={{ flex: 1 }}>
                  <Button
                    label={savedToGallery[frame.file.uri] ? 'Saved to gallery' : 'Save to gallery'}
                    icon="image-plus"
                    variant="secondary"
                    loading={savingUri === frame.file.uri}
                    disabled={savedToGallery[frame.file.uri] || savingUri !== null}
                    onPress={() => onSaveGallery(frame.file.uri)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Remove"
                    icon="delete-outline"
                    variant="danger"
                    onPress={() => removeFrame(frame.file.uri)}
                  />
                </View>
              </View>
            </View>
          ))}

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Library" variant="secondary" onPress={pickFromGallery} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Files" variant="secondary" onPress={pickFromFiles} />
            </View>
          </View>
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
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  playButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: { fontVariant: ['tabular-nums'] },
  nudgeRow: { flexDirection: 'row', gap: spacing.sm },
  nudge: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  frame: { gap: spacing.sm },
  preview: {
    width: '100%',
    borderRadius: radius.lg,
    borderWidth: 1,
    backgroundColor: '#000000',
    maxHeight: 260,
  },
  frameActions: { flexDirection: 'row', gap: spacing.sm },
});

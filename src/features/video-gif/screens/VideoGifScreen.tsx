import { Stack, useLocalSearchParams } from 'expo-router';
import { VideoView } from 'expo-video';
import { useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import {
  parseSharedFiles,
  pickVideo,
  pickVideoFile,
  saveImageToGallery,
  type OutputFile,
} from '@/core/media';
import {
  Button,
  Card,
  OutputCard,
  ProgressBar,
  radius,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes, formatTimestamp } from '@/core/utils/format';

import { usePreviewPlayer } from '../hooks/usePreviewPlayer';
import { GIF_SUPPORTED, makeGif } from '../lib/engine';
import {
  estimateGifBytes,
  FPS,
  LENGTHS,
  WIDTHS,
  type FpsValue,
  type LengthValue,
  type WidthValue,
} from '../lib/options';
import { manifest } from '../manifest';

type Source = { uri: string; name: string; size: number };

type Job =
  | { status: 'idle' }
  | { status: 'running'; progress: number }
  | { status: 'done'; file: OutputFile }
  | { status: 'error'; message: string };

export function VideoGifScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [source, setSource] = useState<Source | null>(() => parseSharedFiles(shared)[0] ?? null);
  const [startMs, setStartMs] = useState(0);
  const [length, setLength] = useState<LengthValue>('3');
  const [width, setWidth] = useState<WidthValue>('480');
  const [fps, setFps] = useState<FpsValue>('10');
  const [job, setJob] = useState<Job>({ status: 'idle' });
  const cancelRef = useRef<(() => void) | null>(null);

  const { player, currentTimeMs, durationMs, size, seekTo } = usePreviewPlayer(source?.uri ?? null);
  const busy = job.status === 'running';

  const reset = () => {
    if (!busy) setJob({ status: 'idle' });
  };

  const choose = async (pick: () => Promise<Source | null>) => {
    const picked = await pick();
    if (!picked) return;
    setSource({ uri: picked.uri, name: picked.name, size: picked.size });
    setStartMs(0);
    setJob({ status: 'idle' });
  };

  const lengthMs = Number(length) * 1000;
  const clipMs = durationMs > 0 ? Math.max(0, Math.min(lengthMs, durationMs - startMs)) : lengthMs;
  const outWidth = Number(width);
  const outHeight =
    size.width > 0 ? Math.round((outWidth * size.height) / size.width / 2) * 2 : outWidth;
  const estimate = estimateGifBytes(outWidth, outHeight, Number(fps), clipMs / 1000);

  const start = () => {
    if (!source || clipMs <= 0) return;
    player.pause();
    setJob({ status: 'running', progress: 0 });
    const gif = makeGif(
      source.uri,
      source.name,
      { startSec: startMs / 1000, durationSec: clipMs / 1000, width: outWidth, fps: Number(fps) },
      (progress) => setJob((j) => (j.status === 'running' ? { status: 'running', progress } : j)),
    );
    cancelRef.current = gif.cancel;
    gif.result.then(
      (file) => setJob({ status: 'done', file }),
      (e: unknown) => {
        const message = e instanceof Error ? e.message : String(e);
        setJob(/cancel/i.test(message) ? { status: 'idle' } : { status: 'error', message });
      },
    );
  };

  const saveToGallery = async (file: OutputFile) => {
    try {
      if (!(await saveImageToGallery(file.uri))) {
        Alert.alert('Permission needed', 'Allow photo access to save the GIF to your gallery.');
        return;
      }
      Alert.alert('Saved', 'The GIF is in your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {!GIF_SUPPORTED && (
        <Card>
          <Text style={{ color: t.danger }}>
            Video to GIF is only available on Android for now.
          </Text>
        </Card>
      )}

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={source ? 'Another video' : 'From gallery'}
            variant={source ? 'secondary' : 'primary'}
            onPress={() => choose(pickVideo)}
            disabled={busy}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label="From files"
            variant="secondary"
            onPress={() => choose(pickVideoFile)}
            disabled={busy}
          />
        </View>
      </View>

      {source && (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {source.name}
            </Text>
            <Text muted>
              {formatBytes(source.size)}
              {durationMs > 0 ? ` · ${formatTimestamp(durationMs)}` : ''}
            </Text>
          </Card>

          <VideoView
            player={player}
            nativeControls
            contentFit="contain"
            style={[styles.video, { backgroundColor: t.surface }]}
          />

          <Card>
            <Text variant="heading">Start</Text>
            <Text muted>
              GIF covers {formatTimestamp(startMs)} – {formatTimestamp(startMs + clipMs)}. Play or
              scrub the video, then tap “Start here”.
            </Text>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button
                  label={`Start here (${formatTimestamp(currentTimeMs)})`}
                  onPress={() => {
                    setStartMs(Math.min(currentTimeMs, Math.max(0, durationMs - 500)));
                    reset();
                  }}
                  disabled={busy}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label="Preview start"
                  variant="secondary"
                  onPress={() => {
                    seekTo(startMs);
                    player.play();
                  }}
                  disabled={busy}
                />
              </View>
            </View>
          </Card>

          <Text variant="heading">Length</Text>
          <Segmented
            options={LENGTHS}
            value={length}
            onChange={(v) => {
              setLength(v);
              reset();
            }}
            disabled={busy}
          />

          <Text variant="heading">Size</Text>
          <Segmented
            options={WIDTHS}
            value={width}
            onChange={(v) => {
              setWidth(v);
              reset();
            }}
            disabled={busy}
          />

          <Segmented
            options={FPS}
            value={fps}
            onChange={(v) => {
              setFps(v);
              reset();
            }}
            disabled={busy}
          />

          <Text variant="caption" muted>
            About {formatBytes(estimate)} · {outWidth}×{outHeight} · no sound (GIFs are silent)
          </Text>

          {job.status === 'running' ? (
            <Card>
              <Text>Making GIF… {Math.round(job.progress * 100)}%</Text>
              <ProgressBar progress={job.progress} />
              <Button label="Cancel" variant="danger" onPress={() => cancelRef.current?.()} />
            </Card>
          ) : (
            <Button
              label="Make GIF"
              icon="file-gif-box"
              onPress={start}
              disabled={!GIF_SUPPORTED || clipMs <= 0}
            />
          )}

          {job.status === 'done' && (
            <>
              <OutputCard
                title="GIF ready"
                subtitle={formatBytes(job.file.size)}
                files={[job.file]}
                mimeType="image/gif"
              />
              <Button
                label="Save to gallery"
                variant="secondary"
                icon="image-plus"
                onPress={() => saveToGallery(job.file)}
              />
            </>
          )}

          {job.status === 'error' && (
            <Card>
              <Text style={{ color: t.danger }}>{job.message}</Text>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  video: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, overflow: 'hidden' },
});

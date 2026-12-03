import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';

import { parseSharedFiles, saveVideoToGallery, VIDEO_MIME, type OutputFile } from '@/core/media';
import {
  Button,
  Card,
  OutputCard,
  ProgressBar,
  ReorderList,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes, formatDuration } from '@/core/utils/format';

import {
  MAX_CLIPS,
  MIN_CLIPS,
  outputSize,
  RESOLUTIONS,
  shouldKeepAudio,
  totalDuration,
  type Clip,
  type Resolution,
} from '../lib/clips';
import { MERGE_SUPPORTED, mergeVideos, readClipInfo } from '../lib/engine';
import { pickClipFiles, pickClipsFromGallery, sharedToClips } from '../lib/pick';
import { manifest } from '../manifest';

const KEEP_AWAKE_TAG = 'video-merge';

type Job =
  | { status: 'idle' }
  | { status: 'running'; progress: number }
  | { status: 'done'; file: OutputFile }
  | { status: 'error'; message: string };

export function MergeVideosScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialClips] = useState(() => sharedToClips(parseSharedFiles(shared), MAX_CLIPS));
  const [clips, setClips] = useState<Clip[]>(initialClips);
  const [resolution, setResolution] = useState<Resolution>('match');
  const [keepAudio, setKeepAudio] = useState(true);
  const [job, setJob] = useState<Job>({ status: 'idle' });
  const cancelRef = useRef<(() => void) | null>(null);
  const busy = job.status === 'running';

  // Fill in duration / size / audio from the native module (rotation-aware).
  const loadInfo = (added: readonly Clip[]) => {
    for (const clip of added) {
      readClipInfo(clip.uri).then((info) => {
        if (!info) return;
        setClips((prev) => prev.map((c) => (c.id === clip.id ? { ...c, ...info } : c)));
      });
    }
  };

  useEffect(() => {
    loadInfo(initialClips);
    // Only the clips shared in on open; later picks load their own info.
  }, [initialClips]);

  // Stop a running merge when leaving the screen.
  useEffect(
    () => () => {
      cancelRef.current?.();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    },
    [],
  );

  const resetResult = () => {
    if (!busy) setJob({ status: 'idle' });
  };

  const add = async (pick: (limit: number) => Promise<Clip[]>) => {
    const room = MAX_CLIPS - clips.length;
    if (room <= 0) return;
    const picked = (await pick(room)).slice(0, room);
    if (picked.length === 0) return;
    setClips((prev) => [...prev, ...picked].slice(0, MAX_CLIPS));
    resetResult();
    loadInfo(picked);
  };

  const first = clips[0];
  const size = outputSize(first, resolution);
  const total = totalDuration(clips);
  const audio = shouldKeepAudio(clips, keepAudio);

  const start = async () => {
    if (clips.length < MIN_CLIPS || !first) return;
    setJob({ status: 'running', progress: 0 });
    await activateKeepAwakeAsync(KEEP_AWAKE_TAG);
    const merge = mergeVideos(
      clips.map((c) => c.uri),
      first.name,
      { ...size, keepAudio: audio },
      (progress) => setJob((j) => (j.status === 'running' ? { status: 'running', progress } : j)),
    );
    cancelRef.current = merge.cancel;
    try {
      const { file } = await merge.result;
      setJob({ status: 'done', file });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setJob(/cancel/i.test(message) ? { status: 'idle' } : { status: 'error', message });
    } finally {
      cancelRef.current = null;
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    }
  };

  const saveToGallery = async (file: OutputFile) => {
    try {
      if (!(await saveVideoToGallery(file.uri))) {
        Alert.alert('Permission needed', 'Allow access to save videos to your gallery.');
        return;
      }
      Alert.alert('Saved', 'The merged video is in your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    }
  };

  const full = clips.length >= MAX_CLIPS;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {!MERGE_SUPPORTED && (
        <Card>
          <Text style={{ color: t.danger }}>
            Merging videos is only available on Android for now.
          </Text>
        </Card>
      )}

      <Text muted>
        Add {MIN_CLIPS}–{MAX_CLIPS} videos, put them in order, then merge.
      </Text>

      <ReorderList
        items={clips}
        keyOf={(c) => c.id}
        disabled={busy}
        onChange={(next) => {
          setClips(next);
          resetResult();
        }}
        renderItem={(c) => (
          <>
            <Text numberOfLines={1}>{c.name}</Text>
            <Text variant="caption" muted>
              {[
                c.durationMs > 0 ? formatDuration(c.durationMs) : null,
                c.width > 0 && c.height > 0 ? `${c.width}×${c.height}` : null,
                c.size > 0 ? formatBytes(c.size) : null,
                c.hasAudio === false ? 'no sound' : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'Reading…'}
            </Text>
          </>
        )}
      />

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={clips.length ? 'Add from gallery' : 'From gallery'}
            variant={clips.length ? 'secondary' : 'primary'}
            onPress={() => add(pickClipsFromGallery)}
            disabled={busy || full}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label="From files"
            variant="secondary"
            onPress={() => add(pickClipFiles)}
            disabled={busy || full}
          />
        </View>
      </View>

      {full && (
        <Text variant="caption" muted>
          That’s the maximum of {MAX_CLIPS} videos.
        </Text>
      )}
      {clips.length === 1 && (
        <Text variant="caption" muted>
          Add at least one more video.
        </Text>
      )}

      {clips.length >= MIN_CLIPS && (
        <>
          <Text variant="heading">Output size</Text>
          <Segmented
            options={RESOLUTIONS}
            value={resolution}
            onChange={(v) => {
              setResolution(v);
              resetResult();
            }}
            disabled={busy}
          />

          <Card>
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text>Keep audio</Text>
                <Text variant="caption" muted>
                  Clips without sound get silence.
                </Text>
              </View>
              <Switch
                value={keepAudio}
                onValueChange={(v) => {
                  setKeepAudio(v);
                  resetResult();
                }}
                disabled={busy}
                trackColor={{ true: t.accent, false: t.border }}
              />
            </View>
          </Card>

          <Text variant="caption" muted>
            {total.complete ? '' : 'At least '}
            {formatDuration(total.ms)} total · {size.width}×{size.height} · H.264 MP4
            {audio ? '' : ' · no sound'}. Clips with a different shape get black bars.
          </Text>

          {job.status === 'running' ? (
            <Card>
              <Text>Merging… {Math.round(job.progress * 100)}%</Text>
              <ProgressBar progress={job.progress} />
              <Text variant="caption" muted>
                Keep the app open until it finishes.
              </Text>
              <Button label="Cancel" variant="danger" onPress={() => cancelRef.current?.()} />
            </Card>
          ) : (
            <Button
              label={`Merge ${clips.length} videos`}
              icon="movie-open-plus-outline"
              onPress={start}
              disabled={!MERGE_SUPPORTED}
            />
          )}
        </>
      )}

      {job.status === 'done' && (
        <>
          <OutputCard
            title="Merged"
            subtitle={formatBytes(job.file.size)}
            files={[job.file]}
            mimeType={VIDEO_MIME}
          />
          <Button
            label="Save to gallery"
            variant="secondary"
            icon="download-outline"
            onPress={() => saveToGallery(job.file)}
          />
        </>
      )}

      {job.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{job.message}</Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});

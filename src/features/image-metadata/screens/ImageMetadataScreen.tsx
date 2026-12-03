import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';

import { parseSharedFiles, saveImageToGallery, toPickedImages } from '@/core/media';
import { Button, Card, OutputCard, ProgressBar, Screen, spacing, Text, useTheme } from '@/core/ui';
import { useTask } from '@/core/utils/useTask';

import { PhotoInfoCard } from '../components/PhotoInfoCard';
import { removeMetadata, type CleanResult } from '../lib/clean';
import {
  pickGalleryPhotos,
  pickPhotoFiles,
  readPhotoInfo,
  type MetaPhoto,
  type PhotoInfo,
} from '../lib/photos';
import { manifest } from '../manifest';

type Item = { photo: MetaPhoto; info: PhotoInfo };

const withInfo = (photos: readonly MetaPhoto[]): Item[] =>
  photos.map((photo) => ({ photo, info: readPhotoInfo(photo) }));

export function ImageMetadataScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [items, setItems] = useState<Item[]>(() =>
    withInfo(toPickedImages(parseSharedFiles(shared))),
  );
  const [progress, setProgress] = useState(0);
  const [savedGallery, setSavedGallery] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);

  const task = useTask<CleanResult>();
  const busy = task.state.status === 'running';

  const resetResults = () => {
    task.reset();
    setSavedGallery(false);
  };

  const add = async (pick: () => Promise<MetaPhoto[]>) => {
    try {
      const picked = await pick();
      if (!picked.length) return;
      setItems((prev) => [...prev, ...withInfo(picked)]);
      resetResults();
    } catch (e) {
      Alert.alert('Could not open photos', e instanceof Error ? e.message : String(e));
    }
  };

  const run = () => {
    if (!items.length) return;
    setProgress(0);
    setSavedGallery(false);
    task.run(() =>
      removeMetadata(
        items.map(({ photo, info }) => ({ photo, kind: info.kind })),
        setProgress,
      ),
    );
  };

  const onSaveAllGallery = async (files: readonly { uri: string }[]) => {
    setSavingGallery(true);
    try {
      for (const f of files) {
        const ok = await saveImageToGallery(f.uri);
        if (!ok) {
          Alert.alert('Permission needed', 'Allow access to save images to your gallery.');
          return;
        }
      }
      setSavedGallery(true);
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  const withLocation = items.filter((i) => i.info.exif.gps).length;
  const result = task.state.status === 'done' ? task.state.result : null;
  const leftover = result?.files.filter((f) => f.leftover.length > 0) ?? [];
  const count = (n: number) => `${n} photo${n === 1 ? '' : 's'}`;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        See the hidden data a photo carries — camera, date, and where it was taken — and remove it
        before sharing.
        {Platform.OS === 'android'
          ? ' Android can hide location from apps; picking from Files is most reliable.'
          : ''}
      </Text>

      {items.length > 1 && (
        <Text variant="heading" style={withLocation ? { color: t.danger } : undefined}>
          {withLocation
            ? `${withLocation} of ${count(items.length)} reveal a location`
            : `None of ${count(items.length)} reveal a location`}
        </Text>
      )}

      {items.map((item, i) => (
        <PhotoInfoCard
          key={item.photo.id}
          photo={item.photo}
          info={item.info}
          disabled={busy}
          onRemove={() => {
            setItems((prev) => prev.filter((_, idx) => idx !== i));
            resetResults();
          }}
        />
      ))}

      <View style={styles.pickRow}>
        <View style={styles.flex}>
          <Button
            label={items.length ? 'Add from gallery' : 'Gallery'}
            icon="image-multiple-outline"
            variant={items.length ? 'secondary' : 'primary'}
            disabled={busy}
            onPress={() => add(pickGalleryPhotos)}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label={items.length ? 'Add files' : 'Files'}
            icon="folder-image"
            variant="secondary"
            disabled={busy}
            onPress={() => add(pickPhotoFiles)}
          />
        </View>
      </View>

      {items.length > 0 && (
        <Button
          label={
            items.length === 1
              ? 'Remove all hidden data'
              : `Remove hidden data from ${count(items.length)}`
          }
          icon="eraser"
          onPress={run}
          loading={busy}
        />
      )}

      {busy && (
        <Card>
          <Text>Removing… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {result && (
        <>
          <OutputCard
            title={`Cleaned ${count(result.files.length)}`}
            subtitle="Re-saved without camera, date, or location data"
            files={result.files}
            mimeType={result.mimeType}
          />
          <Card>
            {leftover.length === 0 ? (
              <Text style={{ color: t.success, fontWeight: '600' }}>✓ No hidden data left</Text>
            ) : (
              leftover.map((f) => (
                <Text key={f.uri} style={{ color: t.danger }}>
                  {f.name} still contains: {f.leftover.join(', ')}
                </Text>
              ))
            )}
          </Card>
          <Button
            label={savedGallery ? 'Saved to gallery' : 'Save to gallery'}
            variant="secondary"
            loading={savingGallery}
            disabled={savedGallery}
            onPress={() => onSaveAllGallery(result.files)}
          />
        </>
      )}

      {task.state.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{task.state.message}</Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pickRow: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});

import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';

import {
  parseSharedFiles,
  pickImages,
  saveImageToGallery,
  toPickedImages,
  type PickedImage,
} from '@/core/media';
import {
  Button,
  Card,
  cardShadow,
  IconButton,
  OutputCard,
  ProgressBar,
  radius,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes, percentSaved } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import {
  convertImages,
  FORMAT_OPTIONS,
  MAX_EDGE_OPTIONS,
  QUALITY_OPTIONS,
  type ConvertResult,
  type ImageOutputFormat,
  type MaxEdgeOption,
  type QualityOption,
} from '../lib/convert';
import { manifest } from '../manifest';

export function ImageConvertScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [images, setImages] = useState<PickedImage[]>(() =>
    toPickedImages(parseSharedFiles(shared)),
  );
  const [format, setFormat] = useState<ImageOutputFormat>('jpeg');
  const [maxEdge, setMaxEdge] = useState<MaxEdgeOption>('orig');
  const [quality, setQuality] = useState<QualityOption>('balanced');
  const [progress, setProgress] = useState(0);
  const [savedGallery, setSavedGallery] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);

  const task = useTask<ConvertResult>();
  const busy = task.state.status === 'running';

  const resetResults = () => {
    task.reset();
    setSavedGallery(false);
  };

  const add = async () => {
    const picked = await pickImages();
    if (!picked.length) return;
    setImages((prev) => [...prev, ...picked]);
    resetResults();
  };

  const run = () => {
    if (!images.length) return;
    setProgress(0);
    setSavedGallery(false);
    task.run(() => convertImages(images, { format, maxEdge, quality }, setProgress));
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

  const result = task.state.status === 'done' ? task.state.result : null;
  const savedPct =
    result && result.beforeBytes > 0 ? percentSaved(result.beforeBytes, result.afterBytes) : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>Resize, compress, or convert photos to JPEG, WebP, or PNG on-device.</Text>

      {images.map((img, i) => (
        <View key={img.id} style={[styles.row, { backgroundColor: t.card, borderColor: t.border }]}>
          <Image source={{ uri: img.uri }} style={[styles.thumb, { borderColor: t.border }]} />
          <View style={styles.meta}>
            <Text numberOfLines={1}>{img.name}</Text>
            <Text variant="caption" muted>
              {[
                img.width && img.height ? `${img.width}×${img.height}` : '',
                img.size > 0 ? formatBytes(img.size) : '',
              ]
                .filter(Boolean)
                .join(' · ') || `Image ${i + 1}`}
            </Text>
          </View>
          <IconButton
            icon="close"
            label="Remove image"
            disabled={busy}
            onPress={() => {
              setImages((prev) => prev.filter((_, idx) => idx !== i));
              resetResults();
            }}
          />
        </View>
      ))}

      <Button
        label={images.length ? 'Add more images' : 'Choose images'}
        variant={images.length ? 'secondary' : 'primary'}
        disabled={busy}
        onPress={add}
      />

      {images.length > 0 && (
        <>
          <Text variant="heading">Format</Text>
          <Segmented
            options={FORMAT_OPTIONS}
            value={format}
            onChange={(f) => {
              setFormat(f);
              resetResults();
            }}
            disabled={busy}
          />

          <Text variant="heading">Max dimension</Text>
          <View style={[styles.chips, { backgroundColor: t.surface, borderColor: t.border }]}>
            {MAX_EDGE_OPTIONS.map((opt) => {
              const selected = opt.value === maxEdge;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: busy }}
                  disabled={busy}
                  onPress={() => {
                    setMaxEdge(opt.value);
                    resetResults();
                  }}
                  style={[
                    styles.chip,
                    selected ? [{ backgroundColor: t.card }, cardShadow(t)] : null,
                    { opacity: busy ? 0.45 : 1 },
                  ]}
                >
                  <Text
                    style={{
                      fontWeight: selected ? '700' : '500',
                      color: selected ? t.accent : t.text,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {format !== 'png' && (
            <>
              <Text variant="heading">Quality</Text>
              <Segmented
                options={QUALITY_OPTIONS}
                value={quality}
                onChange={(q) => {
                  setQuality(q);
                  resetResults();
                }}
                disabled={busy}
              />
            </>
          )}

          <Button
            label={`Convert ${images.length} image${images.length === 1 ? '' : 's'}`}
            onPress={run}
            loading={busy}
          />
        </>
      )}

      {busy && (
        <Card>
          <Text>Processing… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {result && (
        <>
          <OutputCard
            title={
              savedPct !== null && savedPct > 0
                ? `${savedPct}% smaller`
                : `Done (${result.files.length} image${result.files.length === 1 ? '' : 's'})`
            }
            subtitle={
              result.beforeBytes > 0
                ? `${formatBytes(result.beforeBytes)} → ${formatBytes(result.afterBytes)}`
                : undefined
            }
            files={result.files}
            mimeType={result.mimeType}
          />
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  thumb: { width: 44, height: 44, borderRadius: radius.sm, borderWidth: 1 },
  meta: { flex: 1, gap: 2 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xs,
  },
  chip: {
    flexGrow: 1,
    minWidth: '22%',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
});

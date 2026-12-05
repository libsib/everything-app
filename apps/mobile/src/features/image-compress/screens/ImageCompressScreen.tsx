import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';

import {
  deleteFile,
  parseSharedFiles,
  pickImages,
  saveImageToGallery,
  shareFile,
  toPickedImages,
  ZIP_MIME,
  type PickedImage,
} from '@/core/media';
import {
  Button,
  Card,
  Chips,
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
import { useTask } from '@/core/utils/useTask';
import {
  COMPRESS_FORMAT_OPTIONS,
  COMPRESS_PRESETS,
  DEFAULT_QUALITY_PCT,
  MAX_EDGE_OPTIONS,
  maxEdgePx,
  presetForPct,
  qualityApplies,
  qualityFromPct,
  stepQualityPct,
  type CompressFormat,
  type MaxEdgeOption,
} from '@everything/media/image/compress';
import { formatBytes } from '@everything/shared';

import {
  compressImages,
  encodeImage,
  outputFormat,
  zipOutputs,
  type CompressResult,
  type Encoded,
} from '../lib/engine';
import { manifest } from '../manifest';

/** Wait this long after the last change before re-encoding the preview. */
const PREVIEW_DELAY_MS = 350;

type Preview = { key: string; enc: Encoded } | { key: string; error: string };

const PRESET_CHIPS = COMPRESS_PRESETS.map((p) => ({ value: p.value, label: p.label }));
const FORMAT_CHOICES = COMPRESS_FORMAT_OPTIONS.map((o) => ({ value: o.value, label: o.label }));

export function ImageCompressScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [images, setImages] = useState<PickedImage[]>(() =>
    toPickedImages(parseSharedFiles(shared)),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qualityPct, setQualityPct] = useState(DEFAULT_QUALITY_PCT);
  const [format, setFormat] = useState<CompressFormat>('keep');
  const [maxEdge, setMaxEdge] = useState<MaxEdgeOption>('orig');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [progress, setProgress] = useState(0);
  const [savedGallery, setSavedGallery] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);
  const [zipping, setZipping] = useState(false);
  const previewUri = useRef<string | null>(null);

  const task = useTask<CompressResult>();
  const busy = task.state.status === 'running';

  const current = images.find((i) => i.id === selectedId) ?? images[0] ?? null;
  const quality = qualityFromPct(qualityPct);
  const edge = maxEdgePx(maxEdge);
  const previewKey = current ? `${current.id}|${quality}|${format}|${edge ?? 0}` : '';

  // Live preview: re-encode the selected photo shortly after the settings settle.
  useEffect(() => {
    if (!current) return;
    let live = true;
    const timer = setTimeout(() => {
      encodeImage(current, { quality, format, maxEdge: edge }).then(
        (enc) => {
          if (!live) {
            deleteFile(enc.uri);
            return;
          }
          if (previewUri.current) deleteFile(previewUri.current);
          previewUri.current = enc.uri;
          setPreview({ key: previewKey, enc });
        },
        (e: unknown) => {
          if (live)
            setPreview({ key: previewKey, error: e instanceof Error ? e.message : String(e) });
        },
      );
    }, PREVIEW_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [current, quality, format, edge, previewKey]);

  // Remove the last preview file when leaving.
  useEffect(
    () => () => {
      if (previewUri.current) deleteFile(previewUri.current);
    },
    [],
  );

  const resetResults = () => {
    task.reset();
    setSavedGallery(false);
  };

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      resetResults();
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
    task.run(() => compressImages(images, { quality, format, maxEdge: edge }, setProgress));
  };

  const onSaveAllGallery = async (files: readonly { uri: string }[]) => {
    setSavingGallery(true);
    try {
      for (const f of files) {
        if (!(await saveImageToGallery(f.uri))) {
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

  const onShareZip = async (result: CompressResult) => {
    setZipping(true);
    try {
      const zip = await zipOutputs(result.files);
      await shareFile(zip.uri, ZIP_MIME);
    } catch (e) {
      Alert.alert('Could not share', e instanceof Error ? e.message : String(e));
    } finally {
      setZipping(false);
    }
  };

  const result = task.state.status === 'done' ? task.state.result : null;
  const outFormat = current ? outputFormat(current, format) : 'jpeg';
  const shown = preview && current && preview.key.startsWith(`${current.id}|`) ? preview : null;
  const updating = !shown || shown.key !== previewKey;
  const kept = result ? result.items.filter((i) => i.keptOriginal).length : 0;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>Make photos smaller. Tap a photo to preview it with the current settings.</Text>

      {images.map((img) => {
        const selected = current?.id === img.id;
        return (
          <Pressable
            key={img.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`Preview ${img.name}`}
            onPress={() => setSelectedId(img.id)}
            style={[
              styles.row,
              { backgroundColor: t.card, borderColor: selected ? t.accent : t.border },
            ]}
          >
            <Image source={{ uri: img.uri }} style={[styles.thumb, { borderColor: t.border }]} />
            <View style={styles.meta}>
              <Text numberOfLines={1}>{img.name}</Text>
              <Text variant="caption" muted>
                {[
                  img.width && img.height ? `${img.width}×${img.height}` : '',
                  img.size > 0 ? formatBytes(img.size) : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Photo'}
              </Text>
            </View>
            <IconButton
              icon="close"
              label="Remove image"
              disabled={busy}
              onPress={() => {
                setImages((prev) => prev.filter((p) => p.id !== img.id));
                resetResults();
              }}
            />
          </Pressable>
        );
      })}

      <Button
        label={images.length ? 'Add more images' : 'Choose images'}
        variant={images.length ? 'secondary' : 'primary'}
        disabled={busy}
        onPress={add}
      />

      {current && (
        <>
          <View style={styles.headingRow}>
            <Text variant="heading">Quality</Text>
            <Text style={{ fontWeight: '700' }}>
              {qualityApplies(outFormat) ? `${qualityPct}%` : 'Lossless (PNG)'}
            </Text>
          </View>
          <Chips
            options={PRESET_CHIPS}
            value={presetForPct(qualityPct)}
            onChange={(v) => {
              const p = COMPRESS_PRESETS.find((x) => x.value === v);
              if (p) change(setQualityPct)(p.pct);
            }}
            disabled={busy}
          />
          <View style={styles.stepper}>
            <IconButton
              icon="minus"
              label="Lower quality"
              disabled={busy}
              onPress={() => change(setQualityPct)(stepQualityPct(qualityPct, -1))}
            />
            <Text muted>Fine-tune in 5% steps</Text>
            <IconButton
              icon="plus"
              label="Higher quality"
              disabled={busy}
              onPress={() => change(setQualityPct)(stepQualityPct(qualityPct, 1))}
            />
          </View>
          {!qualityApplies(outFormat) && (
            <Text variant="caption" muted>
              PNG is lossless, so quality doesn’t apply. Pick JPEG or WebP, or a smaller max
              dimension, to shrink it.
            </Text>
          )}

          <Text variant="heading">Save as</Text>
          <Segmented
            options={FORMAT_CHOICES}
            value={format}
            onChange={change(setFormat)}
            disabled={busy}
          />

          <Text variant="heading">Max dimension</Text>
          <Chips
            options={MAX_EDGE_OPTIONS}
            value={maxEdge}
            onChange={change(setMaxEdge)}
            disabled={busy}
          />

          <Card>
            <Text variant="heading">Preview</Text>
            <View style={styles.compare}>
              <View style={styles.side}>
                <Image
                  source={{ uri: current.uri }}
                  resizeMode="contain"
                  style={[styles.big, { backgroundColor: t.surface }]}
                />
                <Text variant="caption" muted>
                  Before{current.size > 0 ? ` · ${formatBytes(current.size)}` : ''}
                </Text>
              </View>
              <View style={styles.side}>
                {shown && 'enc' in shown ? (
                  <Image
                    source={{ uri: shown.enc.uri }}
                    resizeMode="contain"
                    style={[styles.big, { backgroundColor: t.surface }]}
                  />
                ) : (
                  <View style={[styles.big, { backgroundColor: t.surface }]} />
                )}
                <Text variant="caption" muted>
                  After
                  {shown && 'enc' in shown ? ` · ${formatBytes(shown.enc.size)}` : ''}
                </Text>
              </View>
            </View>
            {shown && 'error' in shown ? (
              <Text style={{ color: t.danger }}>{shown.error}</Text>
            ) : shown && 'enc' in shown ? (
              <Text muted>
                {shown.enc.keptOriginal
                  ? `Compressed it would be ${formatBytes(shown.enc.size)}, not smaller, so the original is kept.`
                  : `${shown.enc.savedPct}% smaller · ${shown.enc.width}×${shown.enc.height} ${shown.enc.format.toUpperCase()}`}
                {updating ? ' · updating…' : ''}
              </Text>
            ) : (
              <Text muted>Making the preview…</Text>
            )}
          </Card>

          <Button
            label={`Compress ${images.length} image${images.length === 1 ? '' : 's'}`}
            onPress={run}
            loading={busy}
          />
        </>
      )}

      {busy && (
        <Card>
          <Text>Compressing… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {result && (
        <>
          <OutputCard
            title={
              result.savedPct > 0
                ? `${result.savedPct}% smaller`
                : `Done (${result.files.length} image${result.files.length === 1 ? '' : 's'})`
            }
            subtitle={`${formatBytes(result.before)} → ${formatBytes(result.after)}${
              kept > 0
                ? ` · ${kept === 1 ? 'one photo' : `${kept} photos`} kept as the original (no gain)`
                : ''
            }`}
            files={result.files}
            mimeType={result.mimeType}
          />
          <Button
            label={savedGallery ? 'Saved to gallery' : 'Save all to gallery'}
            variant="secondary"
            loading={savingGallery}
            disabled={savedGallery}
            onPress={() => onSaveAllGallery(result.files)}
          />
          {result.files.length > 1 && (
            <Button
              label="Share all as zip"
              icon="folder-zip-outline"
              variant="secondary"
              loading={zipping}
              onPress={() => onShareZip(result)}
            />
          )}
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
  headingRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
  },
  compare: { flexDirection: 'row', gap: spacing.sm },
  side: { flex: 1, gap: spacing.xs, alignItems: 'center' },
  big: { width: '100%', aspectRatio: 1, borderRadius: radius.md },
});

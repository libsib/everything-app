import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, View } from 'react-native';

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
  OutputCard,
  radius,
  Screen,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import { editImage, readImageSize, type EditResult } from '../lib/edit';
import {
  ASPECT_OPTIONS,
  cropFor,
  IDENTITY,
  orientedSize,
  rotateBy,
  type AspectOption,
  type Transform,
} from '../lib/geometry';
import { manifest } from '../manifest';

type Decoded = { uri: string; width: number; height: number };

export function ImageEditScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [image, setImage] = useState<PickedImage | null>(
    () => toPickedImages(parseSharedFiles(shared))[0] ?? null,
  );
  const [decoded, setDecoded] = useState<Decoded | null>(null);
  const [loadError, setLoadError] = useState<{ uri: string; message: string } | null>(null);
  const [transform, setTransform] = useState<Transform>(IDENTITY);
  const [aspect, setAspect] = useState<AspectOption>('original');
  const [boxWidth, setBoxWidth] = useState(0);
  const [savedGallery, setSavedGallery] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);

  const task = useTask<EditResult>();
  const busy = task.state.status === 'running';

  // Decode once per image to learn its real (EXIF-applied) size.
  useEffect(() => {
    if (!image) return;
    let cancelled = false;
    readImageSize(image.uri)
      .then((size) => {
        if (!cancelled) setDecoded({ uri: image.uri, ...size });
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoadError({ uri: image.uri, message: e instanceof Error ? e.message : String(e) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [image]);

  const size = image && decoded?.uri === image.uri ? decoded : null;
  const error = image && loadError?.uri === image.uri ? loadError.message : null;

  const resetResults = () => {
    task.reset();
    setSavedGallery(false);
  };

  const update = (next: Transform) => {
    setTransform(next);
    resetResults();
  };

  const choose = async () => {
    const [picked] = await pickImages();
    if (!picked) return;
    setImage(picked);
    setTransform(IDENTITY);
    setAspect('original');
    resetResults();
  };

  const run = () => {
    if (!image || !size) return;
    setSavedGallery(false);
    task.run(() => editImage(image, transform, aspect));
  };

  const onSaveGallery = async (uri: string) => {
    setSavingGallery(true);
    try {
      if (await saveImageToGallery(uri)) setSavedGallery(true);
      else Alert.alert('Permission needed', 'Allow access to save images to your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  const crop = size ? cropFor(size.width, size.height, transform, aspect) : null;
  const result = task.state.status === 'done' ? task.state.result : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>Rotate, flip, or crop a photo to a common aspect ratio on-device.</Text>

      {image && (
        <View
          style={[styles.previewBox, { backgroundColor: t.surface, borderColor: t.border }]}
          onLayout={(e) => setBoxWidth(e.nativeEvent.layout.width - spacing.sm * 2)}
        >
          {size && crop && boxWidth > 0 ? (
            <Preview
              uri={image.uri}
              width={size.width}
              height={size.height}
              transform={transform}
              crop={crop}
              maxWidth={boxWidth}
              maxHeight={boxWidth * 1.25}
            />
          ) : error ? (
            <Text style={{ color: t.danger }}>{error}</Text>
          ) : (
            <ActivityIndicator color={t.accent} />
          )}
        </View>
      )}

      {image && (
        <Text variant="caption" muted numberOfLines={1}>
          {[
            image.name,
            size ? `${size.width}×${size.height}` : '',
            crop ? `→ ${crop.width}×${crop.height}` : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      )}

      <Button
        label={image ? 'Choose another image' : 'Choose image'}
        variant={image ? 'secondary' : 'primary'}
        disabled={busy}
        onPress={choose}
      />

      {image && size && (
        <>
          <Text variant="heading">Rotate & flip</Text>
          <View style={styles.row}>
            <View style={styles.cell}>
              <Button
                label="Left"
                icon="rotate-left"
                variant="secondary"
                disabled={busy}
                onPress={() => update(rotateBy(transform, -90))}
              />
            </View>
            <View style={styles.cell}>
              <Button
                label="Right"
                icon="rotate-right"
                variant="secondary"
                disabled={busy}
                onPress={() => update(rotateBy(transform, 90))}
              />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.cell}>
              <Button
                label="Mirror"
                icon="flip-horizontal"
                variant="secondary"
                disabled={busy}
                onPress={() => update({ ...transform, flipH: !transform.flipH })}
              />
            </View>
            <View style={styles.cell}>
              <Button
                label="Flip"
                icon="flip-vertical"
                variant="secondary"
                disabled={busy}
                onPress={() => update({ ...transform, flipV: !transform.flipV })}
              />
            </View>
          </View>

          <Text variant="heading">Crop</Text>
          <View style={[styles.chips, { backgroundColor: t.surface, borderColor: t.border }]}>
            {ASPECT_OPTIONS.map((opt) => {
              const selected = opt.value === aspect;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: busy }}
                  disabled={busy}
                  onPress={() => {
                    setAspect(opt.value);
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

          <Button label="Save image" onPress={run} loading={busy} />
        </>
      )}

      {result && (
        <>
          <OutputCard
            title={`Saved ${result.width}×${result.height}`}
            subtitle={`${formatBytes(result.file.size)} · location data removed`}
            files={[result.file]}
            mimeType={result.mimeType}
          />
          <Button
            label={savedGallery ? 'Saved to gallery' : 'Save to gallery'}
            variant="secondary"
            loading={savingGallery}
            disabled={savedGallery}
            onPress={() => onSaveGallery(result.file.uri)}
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

/**
 * Live preview built from view transforms, mirroring the export pipeline:
 * the image is rotated, the rotated box is flipped, and a frame clips it to the crop rect.
 */
function Preview({
  uri,
  width,
  height,
  transform,
  crop,
  maxWidth,
  maxHeight,
}: {
  uri: string;
  width: number;
  height: number;
  transform: Transform;
  crop: { originX: number; originY: number; width: number; height: number };
  maxWidth: number;
  maxHeight: number;
}) {
  const o = orientedSize(width, height, transform.rotation);
  const s = Math.min(maxWidth / crop.width, maxHeight / crop.height);
  return (
    <View style={{ width: crop.width * s, height: crop.height * s, overflow: 'hidden' }}>
      <View
        style={{
          position: 'absolute',
          left: -crop.originX * s,
          top: -crop.originY * s,
          width: o.width * s,
          height: o.height * s,
          transform: [{ scaleX: transform.flipH ? -1 : 1 }, { scaleY: transform.flipV ? -1 : 1 }],
        }}
      >
        <Image
          source={{ uri }}
          resizeMode="stretch"
          style={{
            position: 'absolute',
            left: ((o.width - width) * s) / 2,
            top: ((o.height - height) * s) / 2,
            width: width * s,
            height: height * s,
            transform: [{ rotate: `${transform.rotation}deg` }],
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  previewBox: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 160,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  row: { flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1 },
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
    minWidth: '30%',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
});

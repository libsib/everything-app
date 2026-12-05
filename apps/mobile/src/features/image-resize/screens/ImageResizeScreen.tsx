import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Image, PixelRatio, StyleSheet, Switch, View } from 'react-native';

import {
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
  TextField,
  useTheme,
} from '@/core/ui';
import { useTask } from '@/core/utils/useTask';
import {
  FIT_MODE_OPTIONS,
  LETTERBOX_COLORS,
  parseDimension,
  parsePercent,
  PERCENT_OPTIONS,
  planResize,
  RESIZE_MODE_OPTIONS,
  SOCIAL_SIZES,
  socialSizeLabel,
  type FitMode,
  type ResizeMode,
  type ResizeSpec,
  type SocialSizeId,
} from '@everything/media/image/resize';
import { formatBytes } from '@everything/shared';

import {
  captureLetterbox,
  resizeImages,
  zipOutputs,
  type LetterboxJob,
  type LetterboxViewRef,
  type ResizeResult,
} from '../lib/engine';
import { manifest } from '../manifest';

const RENDER_TIMEOUT_MS = 15_000;

const MODES = RESIZE_MODE_OPTIONS.map((o) => ({ value: o.value, label: o.label }));
const FITS = FIT_MODE_OPTIONS.map((o) => ({ value: o.value, label: `${o.label} · ${o.hint}` }));
const SOCIAL_CHIPS = SOCIAL_SIZES.map((s) => ({ value: s.id, label: socialSizeLabel(s) }));
const PERCENT_CHIPS = PERCENT_OPTIONS.map((p) => ({ value: String(p), label: `${p}%` }));
const COLOR_CHIPS = LETTERBOX_COLORS.map((c) => ({ value: c.value as string, label: c.label }));

export function ImageResizeScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [images, setImages] = useState<PickedImage[]>(() =>
    toPickedImages(parseSharedFiles(shared)),
  );
  const [mode, setMode] = useState<ResizeMode>('social');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [keepAspect, setKeepAspect] = useState(true);
  const [percent, setPercent] = useState('50');
  const [sizeId, setSizeId] = useState<SocialSizeId>('instagram-post');
  const [fit, setFit] = useState<FitMode>('fill');
  const [background, setBackground] = useState<string>(LETTERBOX_COLORS[0].value);
  const [progress, setProgress] = useState(0);
  const [savedGallery, setSavedGallery] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [letterboxJob, setLetterboxJob] = useState<LetterboxJob | null>(null);
  const letterboxRef = useRef<LetterboxViewRef>(null);
  const onLetterboxLoaded = useRef<(() => void) | null>(null);

  const task = useTask<ResizeResult>();
  const busy = task.state.status === 'running';

  const w = parseDimension(width);
  const h = parseDimension(height);
  const pct = parsePercent(percent);
  const widthBad = width.trim() !== '' && w === null;
  const heightBad = height.trim() !== '' && h === null;

  const spec: ResizeSpec | null =
    mode === 'social'
      ? { mode, sizeId, fit, background }
      : mode === 'percent'
        ? pct === null
          ? null
          : { mode, percent: pct }
        : (w === null && h === null) || widthBad || heightBad
          ? null
          : { mode, width: w, height: h, keepAspect };

  const first = images[0];
  const sample =
    first && first.width > 0 && first.height > 0 && spec
      ? planResize({ width: first.width, height: first.height }, spec)
      : null;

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

  /** Mounts the off-screen letterbox view for `job`, waits for its image, captures it. */
  const renderLetterbox = async (job: LetterboxJob): Promise<string> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const loaded = new Promise<void>((resolve, reject) => {
        onLetterboxLoaded.current = resolve;
        timer = setTimeout(
          () => reject(new Error('Timed out drawing the borders.')),
          RENDER_TIMEOUT_MS,
        );
      });
      setLetterboxJob(job);
      await loaded;
      return await captureLetterbox(letterboxRef);
    } finally {
      clearTimeout(timer);
      onLetterboxLoaded.current = null;
      setLetterboxJob(null);
    }
  };

  const run = () => {
    if (!images.length || !spec) return;
    setProgress(0);
    setSavedGallery(false);
    task.run(() => resizeImages(images, spec, renderLetterbox, setProgress));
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

  const onShareZip = async (result: ResizeResult) => {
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
  const px = PixelRatio.get();

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Change the size of photos in pixels or percent, or fit them to social-media sizes. For
        passport photos or a KB limit, use Image size presets.
      </Text>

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
          <Text variant="heading">Resize by</Text>
          <Segmented options={MODES} value={mode} onChange={change(setMode)} disabled={busy} />

          {mode === 'pixels' ? (
            <>
              <View style={styles.pair}>
                <View style={styles.half}>
                  <Text variant="caption" muted>
                    Width (px)
                  </Text>
                  <TextField
                    value={width}
                    onChangeText={change(setWidth)}
                    keyboardType="number-pad"
                    placeholder={first?.width ? String(first.width) : 'e.g. 1080'}
                    invalid={widthBad}
                    editable={!busy}
                    accessibilityLabel="Width in pixels"
                  />
                </View>
                <View style={styles.half}>
                  <Text variant="caption" muted>
                    Height (px)
                  </Text>
                  <TextField
                    value={height}
                    onChangeText={change(setHeight)}
                    keyboardType="number-pad"
                    placeholder={first?.height ? String(first.height) : 'auto'}
                    invalid={heightBad}
                    editable={!busy}
                    accessibilityLabel="Height in pixels"
                  />
                </View>
              </View>
              <View style={styles.switchRow}>
                <View style={styles.meta}>
                  <Text>Keep aspect ratio</Text>
                  <Text variant="caption" muted>
                    {keepAspect
                      ? 'Fill one side and the other follows; fill both to fit inside that box.'
                      : 'The photo is stretched to exactly this size.'}
                  </Text>
                </View>
                <Switch
                  value={keepAspect}
                  onValueChange={change(setKeepAspect)}
                  disabled={busy}
                  accessibilityLabel="Keep aspect ratio"
                />
              </View>
              {(widthBad || heightBad) && (
                <Text variant="caption" style={{ color: t.danger }}>
                  Use whole numbers from 1 to 8192.
                </Text>
              )}
            </>
          ) : mode === 'percent' ? (
            <>
              <Chips
                options={PERCENT_CHIPS}
                value={percent}
                onChange={change(setPercent)}
                disabled={busy}
                minWidth="18%"
              />
              <TextField
                value={percent}
                onChangeText={change(setPercent)}
                keyboardType="decimal-pad"
                placeholder="Percent, 1–400"
                invalid={percent.trim() !== '' && pct === null}
                editable={!busy}
                accessibilityLabel="Scale in percent"
              />
            </>
          ) : (
            <>
              <Chips
                options={SOCIAL_CHIPS}
                value={sizeId}
                onChange={change(setSizeId)}
                disabled={busy}
                minWidth="45%"
              />
              <Text variant="heading">Other shapes</Text>
              <Segmented options={FITS} value={fit} onChange={change(setFit)} disabled={busy} />
              {fit === 'fit' && (
                <>
                  <Text variant="heading">Border colour</Text>
                  <Chips
                    options={COLOR_CHIPS}
                    value={background}
                    onChange={change(setBackground)}
                    disabled={busy}
                    minWidth="30%"
                  />
                </>
              )}
            </>
          )}

          {sample &&
            (sample.ok ? (
              <Text muted>
                {first.name}: {first.width}×{first.height} → {sample.target.width}×
                {sample.target.height}
                {images.length > 1 ? ' (first photo)' : ''}
              </Text>
            ) : (
              <Text style={{ color: t.danger }}>{sample.message}</Text>
            ))}

          <Button
            label={`Resize ${images.length} image${images.length === 1 ? '' : 's'}`}
            onPress={run}
            loading={busy}
            disabled={!spec}
          />
        </>
      )}

      {busy && (
        <Card>
          <Text>Resizing… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {result && (
        <>
          <OutputCard
            title={`Resized ${result.files.length} image${result.files.length === 1 ? '' : 's'}`}
            subtitle={
              result.failed.length > 0
                ? `Skipped ${result.failed.length}: ${result.failed.map((f) => f.message).join(' ')}`
                : result.items.length === 1
                  ? `${result.items[0].width}×${result.items[0].height}`
                  : undefined
            }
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

      {letterboxJob && (
        // Off-screen canvas for "Fit" with borders. Its size in dp makes the native view the
        // target size in pixels; the engine fixes any rounding pixel after capture.
        <View pointerEvents="none" style={styles.offscreen}>
          <View
            ref={letterboxRef}
            collapsable={false}
            style={{
              width: letterboxJob.target.width / px,
              height: letterboxJob.target.height / px,
              backgroundColor: letterboxJob.background,
              overflow: 'hidden',
            }}
          >
            <Image
              source={{ uri: letterboxJob.uri }}
              resizeMode="stretch"
              onLoadEnd={() => onLetterboxLoaded.current?.()}
              style={{
                position: 'absolute',
                left: letterboxJob.rect.x / px,
                top: letterboxJob.rect.y / px,
                width: letterboxJob.rect.width / px,
                height: letterboxJob.rect.height / px,
              }}
            />
          </View>
        </View>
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
  pair: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1, gap: spacing.xs },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  offscreen: { position: 'absolute', top: 0, left: -100_000 },
});

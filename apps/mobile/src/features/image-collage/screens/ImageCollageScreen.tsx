import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, PixelRatio, StyleSheet, View } from 'react-native';

import {
  deleteFile,
  IMAGE_MIME,
  parseSharedFiles,
  pickImages,
  saveImageToGallery,
  toPickedImages,
  type OutputFile,
  type PickedImage,
} from '@/core/media';
import {
  Button,
  Card,
  OutputCard,
  ProgressBar,
  Screen,
  Segmented,
  Text,
  useTheme,
} from '@/core/ui';
import { useTask } from '@/core/utils/useTask';
import {
  ASPECT_OPTIONS,
  BACKGROUNDS,
  cellRect,
  designScale,
  exportSize,
  fitCanvas,
  layoutsFor,
  MAX_PHOTOS,
  MIN_PHOTOS,
  RADIUS_OPTIONS,
  SPACING_OPTIONS,
  swap,
  type AspectId,
  type RadiusOption,
  type SpacingOption,
} from '@everything/media/image/collage';
import { formatBytes } from '@everything/shared';

import { CollageCanvas } from '../components/CollageCanvas';
import { ColorSwatches } from '../components/ColorSwatches';
import { LayoutPicker } from '../components/LayoutPicker';
import { captureCollage, prepareSources, type CanvasViewRef } from '../lib/engine';
import { manifest } from '../manifest';

const PREVIEW_MAX_HEIGHT = 460;
const RENDER_TIMEOUT_MS = 30_000;

type ExportJob = { uris: string[]; size: { width: number; height: number } };

export function ImageCollageScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [images, setImages] = useState<PickedImage[]>(() =>
    toPickedImages(parseSharedFiles(shared)).slice(0, MAX_PHOTOS),
  );
  const [layoutId, setLayoutId] = useState('');
  const [aspect, setAspect] = useState<AspectId>('1:1');
  const [gap, setGap] = useState<SpacingOption>('8');
  const [corner, setCorner] = useState<RadiusOption>('0');
  const [background, setBackground] = useState<string>(BACKGROUNDS[0].value);
  const [selected, setSelected] = useState<number | null>(null);
  const [previewWidth, setPreviewWidth] = useState(0);
  const [progress, setProgress] = useState(0);
  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [savedGallery, setSavedGallery] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);

  const exportRef = useRef<CanvasViewRef>(null);
  const pendingLoads = useRef(0);
  const onRendered = useRef<(() => void) | null>(null);

  const task = useTask<OutputFile>();
  const busy = task.state.status === 'running';

  const layouts = layoutsFor(images.length);
  const layout = layouts.find((l) => l.id === layoutId) ?? layouts[0];
  const preview = fitCanvas(aspect, previewWidth, PREVIEW_MAX_HEIGHT);

  const changed = () => {
    task.reset();
    setSavedGallery(false);
  };

  const add = async () => {
    const picked = await pickImages();
    if (!picked.length) return;
    const room = MAX_PHOTOS - images.length;
    if (picked.length > room) {
      Alert.alert('Too many photos', `A collage holds up to ${MAX_PHOTOS} photos.`);
    }
    setImages((prev) => [...prev, ...picked].slice(0, MAX_PHOTOS));
    setSelected(null);
    changed();
  };

  const onCellPress = (i: number) => {
    if (selected === null) {
      setSelected(i);
      return;
    }
    if (selected !== i) {
      setImages((prev) => swap(prev, selected, i));
      changed();
    }
    setSelected(null);
  };

  const removeSelected = () => {
    if (selected === null) return;
    setImages((prev) => prev.filter((_, idx) => idx !== selected));
    setSelected(null);
    changed();
  };

  const onExportImageLoaded = () => {
    pendingLoads.current -= 1;
    if (pendingLoads.current === 0) onRendered.current?.();
  };

  const run = () => {
    if (!layout) return;
    setProgress(0);
    setSelected(null);
    setSavedGallery(false);
    task.run(async () => {
      const size = exportSize(aspect);
      const gapPx = Number(gap) * designScale(size.width, size.height);
      const rects = layout.cells.map((c) => cellRect(c, size.width, size.height, gapPx));
      const uris = await prepareSources(images, rects, (p) => setProgress(p * 0.9));
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        // Mount a full-resolution copy off screen and wait until every photo has loaded.
        const rendered = new Promise<void>((resolve, reject) => {
          onRendered.current = resolve;
          timer = setTimeout(
            () => reject(new Error('Timed out rendering the collage.')),
            RENDER_TIMEOUT_MS,
          );
        });
        pendingLoads.current = uris.length;
        setExportJob({ uris, size });
        await rendered;
        const file = await captureCollage(exportRef);
        setProgress(1);
        return file;
      } finally {
        clearTimeout(timer);
        onRendered.current = null;
        setExportJob(null);
        uris.forEach(deleteFile);
      }
    });
  };

  const onSaveGallery = async (file: OutputFile) => {
    setSavingGallery(true);
    try {
      const ok = await saveImageToGallery(file.uri);
      if (!ok) {
        Alert.alert('Permission needed', 'Allow access to save images to your gallery.');
        return;
      }
      setSavedGallery(true);
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  const result = task.state.status === 'done' ? task.state.result : null;
  const enough = images.length >= MIN_PHOTOS;
  const exportPx = exportSize(aspect);

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Combine {MIN_PHOTOS}–{MAX_PHOTOS} photos into one image. Tap two photos to swap them.
      </Text>

      <View onLayout={(e) => setPreviewWidth(e.nativeEvent.layout.width)} style={styles.preview}>
        {enough && layout && preview.width > 0 ? (
          <CollageCanvas
            cells={layout.cells}
            uris={images.map((img) => img.uri)}
            width={preview.width}
            height={preview.height}
            spacing={Number(gap)}
            radius={Number(corner)}
            background={background}
            selected={selected}
            onCellPress={busy ? undefined : onCellPress}
          />
        ) : null}
      </View>

      {!enough && (
        <Card>
          <Text muted>
            {images.length === 0
              ? `Choose ${MIN_PHOTOS} to ${MAX_PHOTOS} photos to start.`
              : 'Add at least one more photo.'}
          </Text>
        </Card>
      )}

      {selected !== null && (
        <Card>
          <Text>Photo {selected + 1} selected — tap another photo to swap.</Text>
          <Button label="Remove this photo" variant="danger" onPress={removeSelected} />
        </Card>
      )}

      {images.length < MAX_PHOTOS && (
        <Button
          label={images.length ? 'Add photos' : 'Choose photos'}
          variant={enough ? 'secondary' : 'primary'}
          disabled={busy}
          onPress={add}
        />
      )}

      {enough && layout && (
        <>
          <Text variant="heading">Layout</Text>
          <LayoutPicker
            layouts={layouts}
            value={layout.id}
            aspect={aspect}
            onChange={(id) => {
              setLayoutId(id);
              changed();
            }}
            disabled={busy}
          />

          <Text variant="heading">Shape</Text>
          <Segmented
            options={ASPECT_OPTIONS}
            value={aspect}
            onChange={(a) => {
              setAspect(a);
              changed();
            }}
            disabled={busy}
          />

          <Text variant="heading">Spacing</Text>
          <Segmented
            options={SPACING_OPTIONS}
            value={gap}
            onChange={(g) => {
              setGap(g);
              changed();
            }}
            disabled={busy}
          />

          <Text variant="heading">Corners</Text>
          <Segmented
            options={RADIUS_OPTIONS}
            value={corner}
            onChange={(c) => {
              setCorner(c);
              changed();
            }}
            disabled={busy}
          />

          <Text variant="heading">Background</Text>
          <ColorSwatches
            colors={BACKGROUNDS}
            value={background}
            onChange={(c) => {
              setBackground(c);
              changed();
            }}
            disabled={busy}
          />

          <Button
            label={`Create collage (${exportPx.width}×${exportPx.height})`}
            onPress={run}
            loading={busy}
          />
        </>
      )}

      {busy && (
        <Card>
          <Text>Composing… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {result && (
        <>
          <OutputCard
            title="Collage ready"
            subtitle={formatBytes(result.size)}
            files={[result]}
            mimeType={IMAGE_MIME.jpeg}
          />
          <Button
            label={savedGallery ? 'Saved to gallery' : 'Save to gallery'}
            variant="secondary"
            loading={savingGallery}
            disabled={savedGallery}
            onPress={() => onSaveGallery(result)}
          />
        </>
      )}

      {task.state.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{task.state.message}</Text>
        </Card>
      )}

      {exportJob && layout && (
        // Off-screen, full-resolution copy used only for capture. Its size in dp is chosen so
        // the native view is exactly the export size in pixels (no upscaling blur).
        <View pointerEvents="none" style={styles.offscreen}>
          <CollageCanvas
            ref={exportRef}
            cells={layout.cells}
            uris={exportJob.uris}
            width={exportJob.size.width / PixelRatio.get()}
            height={exportJob.size.height / PixelRatio.get()}
            spacing={Number(gap)}
            radius={Number(corner)}
            background={background}
            onImageLoadEnd={onExportImageLoaded}
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center' },
  offscreen: { position: 'absolute', top: 0, left: -100_000 },
});

import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import {
  parseSharedFiles,
  pickImages,
  toPickedImages,
  type OutputFile,
  type PickedImage,
} from '@/core/media';
import { PDF_MIME } from '@/core/pdf';
import {
  Button,
  Card,
  OutputCard,
  ProgressBar,
  radius,
  ReorderList,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { useTask } from '@/core/utils/useTask';

import { imagesToPdf, type Margin, type PageSize } from '../lib/build';
import { manifest } from '../manifest';

const PAGE_SIZES = [
  { value: 'fit', label: 'Fit image', hint: 'Page = photo shape' },
  { value: 'a4', label: 'A4', hint: 'Standard paper' },
] as const satisfies readonly { value: PageSize; label: string; hint: string }[];

const MARGINS = [
  { value: 'none', label: 'No margin' },
  { value: 'small', label: 'Small margin' },
] as const satisfies readonly { value: Margin; label: string }[];

export function ImagesToPdfScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [images, setImages] = useState<PickedImage[]>(() =>
    toPickedImages(parseSharedFiles(shared)),
  );
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [margin, setMargin] = useState<Margin>('small');
  const [progress, setProgress] = useState(0);
  const task = useTask<OutputFile>();
  const busy = task.state.status === 'running';

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  const add = async () => {
    const picked = await pickImages();
    if (picked.length) change(setImages)([...images, ...picked]);
  };

  const create = () => {
    setProgress(0);
    task.run(() => imagesToPdf(images, { pageSize, margin }, setProgress));
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>Pick photos or scans. Each image becomes one page.</Text>

      <ReorderList
        items={images}
        keyOf={(img) => img.id}
        disabled={busy}
        onChange={change(setImages)}
        renderItem={(img, i) => (
          <View style={styles.item}>
            <Image source={{ uri: img.uri }} style={[styles.thumb, { borderColor: t.border }]} />
            <Text>Page {i + 1}</Text>
          </View>
        )}
      />

      <Button
        label={images.length ? 'Add more images' : 'Choose images'}
        variant={images.length ? 'secondary' : 'primary'}
        onPress={add}
        disabled={busy}
      />

      {images.length > 0 && (
        <>
          <Text variant="heading">Page size</Text>
          <Segmented
            options={PAGE_SIZES}
            value={pageSize}
            onChange={change(setPageSize)}
            disabled={busy}
          />
          <Segmented
            options={MARGINS}
            value={margin}
            onChange={change(setMargin)}
            disabled={busy}
          />

          <Button
            label={`Create PDF (${images.length} page${images.length === 1 ? '' : 's'})`}
            onPress={create}
            loading={busy}
          />
        </>
      )}

      {busy && (
        <Card>
          <Text>Creating… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {task.state.status === 'done' && (
        <OutputCard title="PDF created" files={[task.state.result]} mimeType={PDF_MIME} />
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
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  thumb: { width: 44, height: 44, borderRadius: radius.sm, borderWidth: 1 },
});

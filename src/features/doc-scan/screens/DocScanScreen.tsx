import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, StyleSheet, View } from 'react-native';

import { IMAGE_MIME, type OutputFile } from '@/core/media';
import { errorMessage, PDF_MIME } from '@/core/pdf';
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

import { pagesToImages, pagesToPdf, type OutputKind } from '../lib/build';
import { scanPages, type ScannedPage } from '../lib/engine';
import { manifest } from '../manifest';

const OUTPUTS = [
  { value: 'pdf', label: 'PDF', hint: 'One A4 file' },
  { value: 'images', label: 'Images', hint: 'JPEG per page' },
] as const satisfies readonly { value: OutputKind; label: string; hint: string }[];

export function DocScanScreen() {
  const t = useTheme();
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [output, setOutput] = useState<OutputKind>('pdf');
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const task = useTask<OutputFile[]>();
  const busy = task.state.status === 'running';

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  const scan = async () => {
    setScanning(true);
    try {
      const scanned = await scanPages();
      if (scanned.length) {
        setPages((prev) => [...prev, ...scanned]);
        task.reset();
      }
    } catch (e) {
      Alert.alert('Could not open the scanner', errorMessage(e));
    } finally {
      setScanning(false);
    }
  };

  const create = () => {
    setProgress(0);
    task.run(async () =>
      output === 'pdf' ? [await pagesToPdf(pages, setProgress)] : pagesToImages(pages, setProgress),
    );
  };

  const count = `${pages.length} page${pages.length === 1 ? '' : 's'}`;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Point the camera at a page. Edges are found and cropped automatically; scan as many pages as
        you need.
      </Text>

      <ReorderList
        items={pages}
        keyOf={(p) => p.id}
        disabled={busy}
        onChange={change(setPages)}
        renderItem={(p, i) => (
          <View style={styles.item}>
            <Image source={{ uri: p.uri }} style={[styles.thumb, { borderColor: t.border }]} />
            <Text>Page {i + 1}</Text>
          </View>
        )}
      />

      <Button
        label={pages.length ? 'Scan more pages' : 'Scan pages'}
        icon={pages.length ? 'camera-plus-outline' : 'camera-outline'}
        variant={pages.length ? 'secondary' : 'primary'}
        onPress={scan}
        loading={scanning}
        disabled={busy}
      />

      {pages.length > 0 && (
        <>
          <Text variant="heading">Save as</Text>
          <Segmented
            options={OUTPUTS}
            value={output}
            onChange={change(setOutput)}
            disabled={busy}
          />

          <Button
            label={output === 'pdf' ? `Create PDF (${count})` : `Save images (${count})`}
            onPress={create}
            loading={busy}
            disabled={scanning}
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
        <OutputCard
          title={output === 'pdf' ? 'PDF created' : 'Images ready'}
          files={task.state.result}
          mimeType={output === 'pdf' ? PDF_MIME : IMAGE_MIME.jpeg}
        />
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
  thumb: { width: 44, height: 60, borderRadius: radius.sm, borderWidth: 1 },
});

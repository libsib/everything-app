import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { parseSharedFiles, saveImageToGallery, toPickedFiles, type OutputFile } from '@/core/media';
import { LARGE_PDF_BYTES, usePdfPreview } from '@/core/pdf';
import {
  Button,
  Card,
  OutputCard,
  PageGrid,
  PasswordPrompt,
  ProgressBar,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import {
  exportPdfPages,
  FORMAT_OPTIONS,
  RES_OPTIONS,
  type PageImageFormat,
  type PageResolution,
} from '../lib/exportPages';
import { manifest } from '../manifest';

export function PdfToImagesScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialFile] = useState(() => toPickedFiles(parseSharedFiles(shared))[0] ?? null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [resolution, setResolution] = useState<PageResolution>('standard');
  const [format, setFormat] = useState<PageImageFormat>('jpeg');
  const [progress, setProgress] = useState(0);
  const [savedGallery, setSavedGallery] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);

  const task = useTask<{ files: OutputFile[]; mimeType: string }>();
  const busy = task.state.status === 'running';
  const result = task.state.status === 'done' ? task.state.result : null;
  const taskReset = task.reset;

  const onLoaded = useCallback(
    (pages: number) => {
      setSelected(new Set(Array.from({ length: pages }, (_, i) => i)));
      taskReset();
      setSavedGallery(false);
    },
    [taskReset],
  );

  const { doc, loading, loadError, choose, passwordRequest, unlock } = usePdfPreview(
    initialFile,
    onLoaded,
  );

  const resetResults = () => {
    taskReset();
    setSavedGallery(false);
  };

  const toggle = (i: number) => {
    resetResults();
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const run = () => {
    if (!doc) return;
    setProgress(0);
    setSavedGallery(false);
    task.run(() => exportPdfPages(doc.file, [...selected], { resolution, format }, setProgress));
  };

  const onSaveAllGallery = async (files: readonly OutputFile[]) => {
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

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Button
        label={doc ? 'Choose another PDF' : 'Choose PDF'}
        variant={doc ? 'secondary' : 'primary'}
        onPress={choose}
        disabled={busy || loading}
      />

      {loading && (
        <View style={{ alignItems: 'center', padding: spacing.lg, gap: spacing.sm }}>
          <ActivityIndicator />
          <Text muted>Reading pages…</Text>
        </View>
      )}

      {loadError && (
        <Card>
          <Text style={{ color: t.danger }}>{loadError}</Text>
        </Card>
      )}

      {passwordRequest && !loading && (
        <PasswordPrompt
          fileName={passwordRequest.file.name}
          wrongPassword={passwordRequest.wrongPassword}
          onSubmit={(password) => void unlock(password)}
        />
      )}

      {doc && (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {doc.file.name}
            </Text>
            <Text muted>
              {doc.pages} pages · {formatBytes(doc.file.size)}
            </Text>
            {doc.file.size > LARGE_PDF_BYTES && (
              <Text variant="caption" style={{ color: t.danger }}>
                Large file — rendering many pages may be slow.
              </Text>
            )}
          </Card>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text muted>Tap pages to include</Text>
            <Text
              style={{ color: t.accent }}
              onPress={() => {
                resetResults();
                setSelected(
                  selected.size === doc.pages
                    ? new Set()
                    : new Set(Array.from({ length: doc.pages }, (_, i) => i)),
                );
              }}
            >
              {selected.size === doc.pages ? 'Clear' : 'Select all'}
            </Text>
          </View>

          <PageGrid
            count={doc.pages}
            thumbs={doc.thumbs}
            selected={selected}
            onToggle={toggle}
            disabled={busy}
          />

          <Text variant="heading">Resolution</Text>
          <Segmented
            options={RES_OPTIONS}
            value={resolution}
            onChange={(r) => {
              setResolution(r);
              resetResults();
            }}
            disabled={busy}
          />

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

          <Button
            label={`Export ${selected.size} image${selected.size === 1 ? '' : 's'}`}
            onPress={run}
            loading={busy}
            disabled={selected.size === 0}
          />

          {busy && (
            <Card>
              <Text>Rendering… {Math.round(progress * 100)}%</Text>
              <ProgressBar progress={progress} />
            </Card>
          )}

          {result && (
            <>
              <OutputCard
                title={`${result.files.length} image${result.files.length === 1 ? '' : 's'} ready`}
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
        </>
      )}
    </Screen>
  );
}

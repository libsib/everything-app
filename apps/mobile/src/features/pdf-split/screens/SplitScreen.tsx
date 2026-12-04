import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { parseSharedFiles, toPickedFiles, type OutputFile, ZIP_MIME } from '@/core/media';
import { LARGE_PDF_BYTES, PDF_MIME, usePdfPreview } from '@/core/pdf';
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

import { splitPdf, type SplitMode } from '../lib/split';
import { manifest } from '../manifest';

const MODES = [
  { value: 'keep', label: 'Extract', hint: 'Keep selected' },
  { value: 'remove', label: 'Remove', hint: 'Delete selected' },
  { value: 'each', label: 'Split all', hint: '1 file per page' },
] as const satisfies readonly { value: SplitMode; label: string; hint: string }[];

export function SplitScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialFile] = useState(() => toPickedFiles(parseSharedFiles(shared))[0] ?? null);
  const [mode, setMode] = useState<SplitMode>('keep');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [progress, setProgress] = useState(0);
  const task = useTask<OutputFile[]>();
  const busy = task.state.status === 'running';
  const taskReset = task.reset;

  const onLoaded = useCallback(() => {
    setSelected(new Set());
    taskReset();
  }, [taskReset]);

  const { doc, loading, loadError, choose, passwordRequest, unlock } = usePdfPreview(
    initialFile,
    onLoaded,
  );

  const toggle = (i: number) => {
    task.reset();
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
    task.run(() => splitPdf(doc.file, mode, selected, setProgress));
  };

  const actionLabel =
    mode === 'each'
      ? `Split into ${doc?.pages ?? 0} files (.zip)`
      : mode === 'keep'
        ? `Extract ${selected.size} page${selected.size === 1 ? '' : 's'}`
        : `Remove ${selected.size} page${selected.size === 1 ? '' : 's'}`;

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
                Large file — this may be slow or fail on some phones.
              </Text>
            )}
          </Card>

          <Segmented
            options={MODES}
            value={mode}
            onChange={(m) => {
              setMode(m);
              task.reset();
            }}
            disabled={busy}
          />

          {mode !== 'each' && (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text muted>Tap pages to select</Text>
                <Text
                  style={{ color: t.accent }}
                  onPress={() => {
                    taskReset();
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
            </>
          )}

          <Button
            label={actionLabel}
            onPress={run}
            loading={busy}
            disabled={mode !== 'each' && selected.size === 0}
          />

          {busy && (
            <Card>
              <Text>Working… {Math.round(progress * 100)}%</Text>
              <ProgressBar progress={progress} />
            </Card>
          )}

          {task.state.status === 'done' && (
            <OutputCard
              title={
                task.state.result[0]?.name.endsWith('.zip')
                  ? `${doc.pages} pages in one .zip`
                  : task.state.result.length === 1
                    ? 'Done'
                    : `${task.state.result.length} files`
              }
              files={task.state.result}
              mimeType={task.state.result[0]?.name.endsWith('.zip') ? ZIP_MIME : PDF_MIME}
            />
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

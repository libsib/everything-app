import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import {
  parseSharedFiles,
  pickPdfs,
  toPickedFiles,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import { LARGE_PDF_BYTES, PDF_MIME } from '@/core/pdf';
import {
  Button,
  Card,
  OutputCard,
  ProgressBar,
  ReorderList,
  Screen,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import { mergePdfs } from '../lib/merge';
import { manifest } from '../manifest';

export function MergeScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [files, setFiles] = useState<PickedFile[]>(() => toPickedFiles(parseSharedFiles(shared)));
  const [progress, setProgress] = useState(0);
  const task = useTask<OutputFile>();
  const busy = task.state.status === 'running';
  const total = files.reduce((sum, f) => sum + f.size, 0);

  const add = async () => {
    const picked = await pickPdfs({ multiple: true });
    if (picked.length === 0) return;
    setFiles((prev) => [...prev, ...picked]);
    task.reset();
  };

  const merge = () => {
    setProgress(0);
    task.run(() => mergePdfs(files, (done, n) => setProgress(done / n)));
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>Add PDFs, put them in order, then merge.</Text>

      <ReorderList
        items={files}
        keyOf={(f) => f.id}
        disabled={busy}
        onChange={(next) => {
          setFiles(next);
          task.reset();
        }}
        renderItem={(f, i) => (
          <>
            <Text numberOfLines={1}>
              {i + 1}. {f.name}
            </Text>
            <Text variant="caption" muted>
              {formatBytes(f.size)}
            </Text>
          </>
        )}
      />

      <Button
        label={files.length ? 'Add more PDFs' : 'Choose PDFs'}
        variant={files.length ? 'secondary' : 'primary'}
        onPress={add}
        disabled={busy}
      />

      {total > LARGE_PDF_BYTES && (
        <Text variant="caption" style={{ color: t.danger }}>
          These files are large ({formatBytes(total)}). Merging may be slow or fail on some phones.
        </Text>
      )}

      {files.length >= 2 && (
        <Button label={`Merge ${files.length} PDFs`} onPress={merge} loading={busy} />
      )}
      {files.length === 1 && (
        <Text variant="caption" muted>
          Add at least one more PDF.
        </Text>
      )}

      {busy && (
        <Card>
          <Text>Merging… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {task.state.status === 'done' && (
        <OutputCard title="Merged" files={[task.state.result]} mimeType={PDF_MIME} />
      )}

      {task.state.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{task.state.message}</Text>
        </Card>
      )}
    </Screen>
  );
}

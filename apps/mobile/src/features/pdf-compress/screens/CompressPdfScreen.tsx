import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { LEVEL_OPTIONS, LEVELS, type CompressLevel } from '@everything/pdf';

import { parseSharedFiles, pickPdfs, toPickedFiles, type PickedFile } from '@/core/media';
import { LARGE_PDF_BYTES, PDF_MIME } from '@/core/pdf';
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
import { formatBytes, percentSaved } from '@everything/shared';
import { useTask } from '@/core/utils/useTask';

import { compressPdf, type CompressResult } from '../lib/compress';
import { manifest } from '../manifest';

export function CompressPdfScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [file, setFile] = useState<PickedFile | null>(
    () => toPickedFiles(parseSharedFiles(shared))[0] ?? null,
  );
  const [level, setLevel] = useState<CompressLevel>('balanced');
  const [progress, setProgress] = useState(0);
  const task = useTask<CompressResult>();
  const busy = task.state.status === 'running';

  const choose = async () => {
    const [picked] = await pickPdfs({ multiple: false });
    if (!picked) return;
    setFile(picked);
    task.reset();
  };

  const run = () => {
    if (!file) return;
    setProgress(0);
    task.run(() => compressPdf(file, LEVELS[level], setProgress));
  };

  const result = task.state.status === 'done' ? task.state.result : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Works best on scanned documents and PDFs with photos. Text-only PDFs are already small.
      </Text>

      <Button
        label={file ? 'Choose another PDF' : 'Choose PDF'}
        variant={file ? 'secondary' : 'primary'}
        onPress={choose}
        disabled={busy}
      />

      {file && (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {file.name}
            </Text>
            <Text muted>{formatBytes(file.size)}</Text>
            {file.size > LARGE_PDF_BYTES && (
              <Text variant="caption" style={{ color: t.danger }}>
                Large file — this may be slow or fail on some phones.
              </Text>
            )}
          </Card>

          <Text variant="heading">Compression</Text>
          <Segmented
            options={LEVEL_OPTIONS}
            value={level}
            onChange={(l) => {
              setLevel(l);
              task.reset();
            }}
            disabled={busy}
          />

          <Button label="Compress" onPress={run} loading={busy} />
        </>
      )}

      {busy && (
        <Card>
          <Text>Compressing images… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {result?.output && file && (
        <OutputCard
          title={`${percentSaved(file.size, result.output.size)}% smaller`}
          subtitle={`${formatBytes(file.size)} → ${formatBytes(result.output.size)} · ${result.stats.recompressed} of ${result.stats.images} images compressed`}
          files={[result.output]}
          mimeType={PDF_MIME}
        />
      )}

      {result && !result.output && (
        <Card>
          <Text>
            {result.stats.images === 0
              ? "This PDF has no photos we can compress — it's likely text or vector graphics, which are already compact."
              : 'Could not make this PDF smaller at this level. Try "Strong".'}
          </Text>
        </Card>
      )}

      {task.state.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{task.state.message}</Text>
        </Card>
      )}
    </Screen>
  );
}

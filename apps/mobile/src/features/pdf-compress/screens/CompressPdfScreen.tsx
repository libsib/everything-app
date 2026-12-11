import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { LEVEL_OPTIONS, type CompressLevel } from '@everything/pdf';
import { formatBytes } from '@everything/shared';

import {
  parseSharedFiles,
  pickPdfs,
  toPickedFiles,
  zipOutputs,
  ZIP_MIME,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import { LARGE_PDF_BYTES, PDF_MIME } from '@/core/pdf';
import {
  Button,
  Card,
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

import { compressBatchPdfs, type BatchItemStatus, type BatchPdfResult } from '../lib/compress';
import { manifest } from '../manifest';

function statusBadge(
  status: BatchItemStatus | undefined,
  t: ReturnType<typeof useTheme>,
): { label: string; fg: string; bg: string } | null {
  if (!status) return null;
  switch (status.status) {
    case 'queued':
      return { label: 'Queued', fg: t.muted, bg: t.surface };
    case 'running':
      return { label: 'Compressing…', fg: t.accent, bg: t.accentSoft };
    case 'done':
      return { label: `${status.savedPct}% smaller`, fg: t.success, bg: t.successSoft };
    case 'compact':
      return { label: 'Already compact', fg: t.muted, bg: t.surface };
    case 'error':
      return { label: 'Failed', fg: t.danger, bg: t.dangerSoft };
  }
}

export function CompressPdfScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [files, setFiles] = useState<PickedFile[]>(() => toPickedFiles(parseSharedFiles(shared)));
  const [level, setLevel] = useState<CompressLevel>('balanced');
  const [flattenPages, setFlattenPages] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statuses, setStatuses] = useState<Record<string, BatchItemStatus>>({});
  const [zipFile, setZipFile] = useState<OutputFile | null>(null);
  const [zipping, setZipping] = useState(false);

  const task = useTask<BatchPdfResult>();
  const busy = task.state.status === 'running';

  const resetResults = () => {
    task.reset();
    setStatuses({});
    setZipFile(null);
  };

  const choose = async () => {
    const picked = await pickPdfs({ multiple: true });
    if (picked.length === 0) return;
    setFiles((prev) => [...prev, ...picked]);
    resetResults();
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    resetResults();
  };

  const run = (flatten = flattenPages) => {
    if (files.length === 0) return;
    const initial: Record<string, BatchItemStatus> = {};
    for (const file of files) initial[file.id] = { status: 'queued' };
    setStatuses(initial);
    setZipFile(null);
    setProgress(0);

    task.run(() =>
      compressBatchPdfs(files, level, flatten, setProgress, (fileId, nextStatus) => {
        setStatuses((prev) => ({ ...prev, [fileId]: nextStatus }));
      }),
    );
  };

  const packZip = async (outputs: readonly OutputFile[]) => {
    setZipping(true);
    try {
      const zip = await zipOutputs(outputs, 'compressed-pdfs.zip');
      setZipFile(zip);
    } catch (e) {
      Alert.alert('Could not create zip', e instanceof Error ? e.message : String(e));
    } finally {
      setZipping(false);
    }
  };

  const result = task.state.status === 'done' ? task.state.result : null;
  const singleFile = files.length === 1 ? files[0] : null;
  const singleItem = result && singleFile ? result.items[singleFile.id] : null;

  const canSuggestFlatten =
    !!singleFile &&
    singleItem &&
    (singleItem.status === 'compact' ||
      (singleItem.status === 'done' &&
        singleItem.savedPct < 15 &&
        singleItem.output.size >= 512 * 1024)) &&
    !singleItem.flattened;

  const singleDoneSubtitle = (
    item: Extract<BatchItemStatus, { status: 'done' }>,
    sizeBefore: number,
  ) => {
    const sizes = `${formatBytes(sizeBefore)} → ${formatBytes(item.output.size)}`;
    if (item.flattened && item.pageCount) return `${sizes} · Flattened ${item.pageCount} pages`;
    if (item.stats.recompressed > 0) {
      return `${sizes} · ${item.stats.recompressed} of ${item.stats.images} images compressed`;
    }
    return `${sizes} · Optimized PDF streams & structure`;
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Compresses photos, lossless raster images, and bloated PDF streams while keeping text crisp.
        Enable page flattening for vector-heavy or stubborn PDFs.
      </Text>

      {files.map((file) => {
        const badge = statusBadge(statuses[file.id], t);
        const itemStatus = statuses[file.id];
        return (
          <Card key={file.id}>
            <View style={styles.fileRow}>
              <View style={styles.fileMeta}>
                <Text variant="heading" numberOfLines={1}>
                  {file.name}
                </Text>
                <Text variant="caption" muted>
                  {formatBytes(file.size)}
                  {itemStatus?.status === 'done' && files.length > 1
                    ? ` → ${formatBytes(itemStatus.output.size)}`
                    : ''}
                </Text>
              </View>
              {badge ? (
                <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                  <Text variant="caption" style={{ color: badge.fg, fontWeight: '700' }}>
                    {badge.label}
                  </Text>
                </View>
              ) : null}
              <IconButton
                icon="close"
                label={`Remove ${file.name}`}
                disabled={busy}
                onPress={() => removeFile(file.id)}
              />
            </View>
            {file.size > LARGE_PDF_BYTES && (
              <Text variant="caption" style={{ color: t.danger }}>
                Large file — this may be slow or fail on some phones.
              </Text>
            )}
            {itemStatus?.status === 'error' && files.length > 1 && (
              <Text variant="caption" style={{ color: t.danger }}>
                {itemStatus.message}
              </Text>
            )}
          </Card>
        );
      })}

      <Button
        label={files.length > 0 ? 'Add more PDFs' : 'Choose PDFs'}
        variant={files.length > 0 ? 'secondary' : 'primary'}
        onPress={choose}
        disabled={busy}
      />

      {files.length > 0 && (
        <>
          <Text variant="heading">Compression</Text>
          <Segmented
            options={LEVEL_OPTIONS}
            value={level}
            onChange={(l) => {
              setLevel(l);
              resetResults();
            }}
            disabled={busy}
          />

          <Card>
            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text variant="heading">Flatten pages as images</Text>
                <Text variant="caption" muted>
                  Rebuilds pages as compressed images for minimum size (text becomes non-selectable)
                </Text>
              </View>
              <Switch
                value={flattenPages}
                disabled={busy}
                onValueChange={(v) => {
                  setFlattenPages(v);
                  resetResults();
                }}
              />
            </View>
          </Card>

          <Button
            label={files.length === 1 ? 'Compress' : `Compress ${files.length} PDFs`}
            onPress={() => run()}
            loading={busy}
          />
        </>
      )}

      {busy && (
        <Card>
          <Text>
            {flattenPages ? 'Flattening pages…' : 'Compressing PDF…'} {Math.round(progress * 100)}%
          </Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {/* Single-PDF result */}
      {result && singleFile && singleItem?.status === 'done' && (
        <>
          <OutputCard
            title={`${singleItem.savedPct}% smaller`}
            subtitle={singleDoneSubtitle(singleItem, singleFile.size)}
            files={[singleItem.output]}
            mimeType={PDF_MIME}
          />
          {canSuggestFlatten && (
            <Card>
              <Text variant="caption" muted>
                Still large? Flattening pages can shrink dense vectors or fonts much further.
              </Text>
              <Button
                label="Flatten pages to shrink further"
                variant="secondary"
                onPress={() => {
                  setFlattenPages(true);
                  run(true);
                }}
              />
            </Card>
          )}
        </>
      )}

      {result && singleFile && singleItem?.status === 'compact' && (
        <Card>
          <Text>
            {singleItem.flattened
              ? 'Flattening pages did not shrink this PDF further at this level. Try "Strong".'
              : singleItem.stats.images === 0
                ? 'This PDF has no raster photos and its streams are already compact.'
                : 'Could not make this PDF smaller at this level. Try "Strong" or flatten pages.'}
          </Text>
          {!singleItem.flattened && (
            <Button
              label="Flatten pages as images"
              variant="secondary"
              onPress={() => {
                setFlattenPages(true);
                run(true);
              }}
            />
          )}
        </Card>
      )}

      {result && singleFile && singleItem?.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{singleItem.message}</Text>
        </Card>
      )}

      {/* Multi-PDF batch result */}
      {result && files.length > 1 && result.compressedOutputs.length > 0 && (
        <>
          <OutputCard
            title={
              result.savedPct > 0
                ? `${result.savedPct}% smaller overall`
                : `Done (${result.compressedOutputs.length} PDFs)`
            }
            subtitle={`${formatBytes(result.totalBefore)} → ${formatBytes(result.totalAfter)} · ${result.compressedOutputs.length} of ${files.length} PDFs compressed`}
            files={result.compressedOutputs}
            mimeType={PDF_MIME}
          />
          {result.compressedOutputs.length >= 2 && (
            <Button
              label="Pack as .zip"
              icon="folder-zip-outline"
              variant="secondary"
              loading={zipping}
              onPress={() => packZip(result.compressedOutputs)}
            />
          )}
          {zipFile && (
            <OutputCard
              title="Packed as .zip"
              subtitle={`${result.compressedOutputs.length} compressed PDFs`}
              files={[zipFile]}
              mimeType={ZIP_MIME}
            />
          )}
        </>
      )}

      {result && files.length > 1 && result.compressedOutputs.length === 0 && (
        <Card>
          <Text>
            None of the selected PDFs could be made smaller at this level. Try &quot;Strong&quot;,
            enable page flattening, or check any failed items above.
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

const styles = StyleSheet.create({
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  fileMeta: { flex: 1, gap: 2 },
  badge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  switchText: { flex: 1, gap: 2 },
});

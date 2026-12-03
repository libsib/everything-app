import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ZIP_MIME, type OutputFile, type PickedAnyFile } from '@/core/media';
import {
  Button,
  Card,
  IconButton,
  OutputCard,
  ProgressBar,
  Segmented,
  spacing,
  Text,
  TextField,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import { createZip } from '../lib/engine';
import { defaultArchiveName, toArchiveFileName } from '../lib/names';
import { pickFilesForZip, pickMediaForZip } from '../lib/pick';
import { MAX_ZIP_BYTES, type Compression } from '../lib/write';

const COMPRESSION = [
  { value: 'store', label: 'Store', hint: 'Fastest' },
  { value: 'normal', label: 'Normal', hint: 'Smaller' },
] as const;

export function CreateZipPanel() {
  const t = useTheme();
  const [files, setFiles] = useState<PickedAnyFile[]>([]);
  const [name, setName] = useState(defaultArchiveName);
  const [compression, setCompression] = useState<Compression>('normal');
  const [progress, setProgress] = useState(0);
  const task = useTask<OutputFile>();
  const busy = task.state.status === 'running';
  const total = files.reduce((sum, f) => sum + f.size, 0);

  const add = async (pick: () => Promise<PickedAnyFile[]>) => {
    const picked = await pick();
    if (picked.length === 0) return;
    setFiles((prev) => [...prev, ...picked]);
    task.reset();
  };

  const remove = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    task.reset();
  };

  const create = () => {
    setProgress(0);
    task.run(() => createZip(files, toArchiveFileName(name), compression, setProgress));
  };

  return (
    <>
      <Text muted>Add files, photos or videos and pack them into one .zip.</Text>

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label="Add files"
            icon="file-plus-outline"
            variant={files.length ? 'secondary' : 'primary'}
            onPress={() => add(pickFilesForZip)}
            disabled={busy}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label="Gallery"
            icon="image-multiple-outline"
            variant="secondary"
            onPress={() => add(pickMediaForZip)}
            disabled={busy}
          />
        </View>
      </View>

      {files.length > 0 && (
        <Card>
          <Text variant="heading">
            {files.length} {files.length === 1 ? 'file' : 'files'} · {formatBytes(total)}
          </Text>
          {files.map((f) => (
            <View key={f.id} style={styles.fileRow}>
              <View style={styles.flex}>
                <Text numberOfLines={1}>{f.name}</Text>
                <Text variant="caption" muted>
                  {formatBytes(f.size)}
                </Text>
              </View>
              <IconButton
                icon="close"
                label={`Remove ${f.name}`}
                onPress={() => remove(f.id)}
                disabled={busy}
              />
            </View>
          ))}
        </Card>
      )}

      {files.length > 0 && (
        <>
          <Text variant="label" muted>
            ARCHIVE NAME
          </Text>
          <TextField
            value={name}
            onChangeText={(v) => {
              setName(v);
              task.reset();
            }}
            placeholder={defaultArchiveName()}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
          />

          <Text variant="label" muted>
            COMPRESSION
          </Text>
          <Segmented
            options={COMPRESSION}
            value={compression}
            onChange={(v) => {
              setCompression(v);
              task.reset();
            }}
            disabled={busy}
          />
          <Text variant="caption" muted>
            Photos, videos, PDFs and other already-compressed files are always stored as-is.
          </Text>

          {total > MAX_ZIP_BYTES ? (
            <Text style={{ color: t.danger }}>
              These files add up to {formatBytes(total)}. A zip can hold up to 4 GB.
            </Text>
          ) : (
            <Button
              label={`Create ${toArchiveFileName(name)}`}
              icon="folder-zip-outline"
              onPress={create}
              loading={busy}
            />
          )}
        </>
      )}

      {busy && (
        <Card>
          <Text>Zipping… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {task.state.status === 'done' && (
        <OutputCard
          title="Zip ready"
          subtitle={`${files.length} ${files.length === 1 ? 'file' : 'files'} · ${formatBytes(total)} → ${formatBytes(task.state.result.size)}`}
          files={[task.state.result]}
          mimeType={ZIP_MIME}
        />
      )}

      {task.state.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{task.state.message}</Text>
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { OutputFile, PickedAnyFile, SharedFileItem } from '@/core/media';
import {
  Button,
  Card,
  Icon,
  OutputCard,
  ProgressBar,
  radius,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';
import { useTask } from '@/core/utils/useTask';

import { extractAll, extractOne, openZip } from '../lib/engine';
import { mimeForName } from '../lib/names';
import { pickZip } from '../lib/pick';
import type { ZipIndex, ZipItem } from '../lib/read';

/** Long archives are listed partially; everything is still extracted. */
const MAX_LISTED_ENTRIES = 200;
const MAX_LISTED_OUTPUTS = 50;

type Extracted = { label: string; files: OutputFile[] };

/** Splits outputs into share groups, since each OutputCard shares with one MIME type. */
function groupByMime(files: readonly OutputFile[]) {
  const groups = new Map<string, OutputFile[]>();
  for (const f of files.slice(0, MAX_LISTED_OUTPUTS)) {
    const mime = mimeForName(f.name);
    groups.set(mime, [...(groups.get(mime) ?? []), f]);
  }
  return [...groups.entries()];
}

export function OpenZipPanel({ initial }: { initial: SharedFileItem | null }) {
  const t = useTheme();
  const [zip, setZip] = useState<PickedAnyFile | null>(initial);
  const [progress, setProgress] = useState(0);
  const index = useTask<ZipIndex>();
  const extraction = useTask<Extracted>();
  const busy = index.state.status === 'running' || extraction.state.status === 'running';
  const { run: runIndex } = index;

  useEffect(() => {
    if (zip) void runIndex(() => openZip(zip.uri));
  }, [zip, runIndex]);

  const choose = async () => {
    const picked = await pickZip();
    if (!picked) return;
    extraction.reset();
    setZip(picked);
  };

  const extract = (label: string, job: () => Promise<OutputFile[]>) => {
    setProgress(0);
    extraction.run(async () => ({ label, files: await job() }));
  };

  const onEntry = (item: ZipItem) => {
    if (!zip || busy) return;
    extract(item.name, async () => [await extractOne(zip.uri, item, setProgress)]);
  };

  const listing = index.state.status === 'done' ? index.state.result : null;
  const extractable = listing ? listing.items.filter((i) => !i.encrypted) : [];
  const result = extraction.state.status === 'done' ? extraction.state.result : null;

  return (
    <>
      <Text muted>Open a .zip to see what’s inside, then extract one file or all of them.</Text>

      <Button
        label={zip ? 'Open another zip' : 'Choose a zip'}
        icon="folder-open-outline"
        variant={zip ? 'secondary' : 'primary'}
        onPress={choose}
        disabled={busy}
      />

      {zip && index.state.status === 'running' && <Text muted>Reading {zip.name}…</Text>}

      {index.state.status === 'error' && (
        <Card>
          <Text variant="heading" numberOfLines={1}>
            {zip?.name}
          </Text>
          <Text style={{ color: t.danger }}>{index.state.message}</Text>
        </Card>
      )}

      {zip && listing && (
        <Card>
          <Text variant="heading" numberOfLines={1}>
            {zip.name}
          </Text>
          <Text muted>
            {listing.items.length} {listing.items.length === 1 ? 'file' : 'files'} ·{' '}
            {formatBytes(listing.totalSize)} unpacked
          </Text>
          {listing.encryptedCount > 0 && (
            <Text style={{ color: t.danger }}>
              {listing.encryptedCount === listing.items.length
                ? 'This zip is password-protected.'
                : `${listing.encryptedCount} files are password-protected.`}{' '}
              Encrypted zips aren’t supported yet.
            </Text>
          )}
          {listing.unsafeCount > 0 && (
            <Text variant="caption" style={{ color: t.danger }}>
              Skipped {listing.unsafeCount} entries with unsafe paths.
            </Text>
          )}
          {listing.items.length === 0 && <Text muted>This zip has no files.</Text>}

          {listing.items.slice(0, MAX_LISTED_ENTRIES).map((item, i, shown) => (
            <View key={`${item.path}-${item.offset}`} style={styles.entryGroup}>
              {item.folder && item.folder !== shown[i - 1]?.folder ? (
                <View style={styles.folder}>
                  <Icon name="folder-outline" size={16} color={t.muted} />
                  <Text variant="caption" muted numberOfLines={1} style={styles.flex}>
                    {item.folder}
                  </Text>
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Extract ${item.name}`}
                disabled={busy}
                onPress={() => onEntry(item)}
                style={({ pressed }) => [
                  styles.entry,
                  item.folder ? styles.nested : null,
                  { backgroundColor: t.surface, opacity: busy ? 0.5 : pressed ? 0.7 : 1 },
                ]}
              >
                <Icon
                  name={item.encrypted ? 'lock-outline' : 'file-outline'}
                  size={18}
                  color={item.encrypted ? t.danger : t.accent}
                />
                <Text numberOfLines={1} style={styles.flex}>
                  {item.name}
                </Text>
                <Text variant="caption" muted>
                  {formatBytes(item.size)}
                </Text>
              </Pressable>
            </View>
          ))}
          {listing.items.length > MAX_LISTED_ENTRIES && (
            <Text variant="caption" muted>
              +{listing.items.length - MAX_LISTED_ENTRIES} more files. Use “Extract all” to get
              everything.
            </Text>
          )}
          {extractable.length > 0 && (
            <Text variant="caption" muted>
              Tap a file to extract just that one.
            </Text>
          )}
        </Card>
      )}

      {zip && extractable.length > 0 && (
        <Button
          label={`Extract all (${extractable.length})`}
          icon="archive-arrow-down-outline"
          onPress={() =>
            extract(`${extractable.length} files`, () =>
              extractAll(zip.uri, zip.name, extractable, setProgress),
            )
          }
          loading={extraction.state.status === 'running'}
          disabled={busy}
        />
      )}

      {extraction.state.status === 'running' && (
        <Card>
          <Text>Extracting… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {result &&
        groupByMime(result.files).map(([mime, files], i) => (
          <OutputCard
            key={mime}
            title={i === 0 ? `Extracted ${result.label}` : 'More files'}
            subtitle={
              i === 0 && result.files.length > MAX_LISTED_OUTPUTS
                ? `Showing ${MAX_LISTED_OUTPUTS} of ${result.files.length}. Tap a file above to share any other.`
                : undefined
            }
            files={files}
            mimeType={mime}
          />
        ))}

      {result && result.files.length === 0 && (
        <Card>
          <Text muted>Nothing to extract.</Text>
        </Card>
      )}

      {extraction.state.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{extraction.state.message}</Text>
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  entryGroup: { gap: spacing.xs },
  folder: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm + 2,
  },
  nested: { marginLeft: spacing.md },
});

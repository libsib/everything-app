import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { pickAnyFile, type PickedAnyFile } from '@/core/media';
import { Button, Card, Icon, Segmented, spacing, Text, TextField, useTheme } from '@/core/ui';
import { formatBytes } from '@/core/utils/format';

import { HASH_ALGORITHMS, LARGE_FILE_BYTES, sameDigest, type HashAlgorithm } from '../lib/digest';
import { hashFile, hashText } from '../lib/engine';
import { ResultBox } from './ResultBox';

export type HashSource = 'text' | 'file';

const SOURCES = [
  { value: 'text', label: 'Text' },
  { value: 'file', label: 'File' },
] as const satisfies readonly { value: HashSource; label: string }[];

const ALGOS = HASH_ALGORITHMS.map((a) => ({ value: a, label: a }));

/** A digest tagged with what it was computed from, so stale results are never shown. */
type Computed = { key: string; hex: string } | { key: string; error: string };

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

type Props = {
  text: string;
  source: HashSource;
  onSourceChange: (source: HashSource) => void;
};

export function HashPanel({ text, source, onSourceChange }: Props) {
  const t = useTheme();
  const [algo, setAlgo] = useState<HashAlgorithm>('SHA-256');
  const [file, setFile] = useState<PickedAnyFile | null>(null);
  const [computed, setComputed] = useState<Computed | null>(null);
  const [expected, setExpected] = useState('');

  const key =
    source === 'text' ? `text:${algo}:${text}` : file ? `file:${algo}:${file.id}` : 'file:none';

  useEffect(() => {
    const job = source === 'text' ? hashText(text, algo) : file ? hashFile(file.uri, algo) : null;
    if (!job) return;
    let live = true;
    job.then(
      (hex) => live && setComputed({ key, hex }),
      (e) => live && setComputed({ key, error: errorText(e) }),
    );
    return () => {
      live = false;
    };
  }, [key, source, text, file, algo]);

  const pick = async () => {
    try {
      const picked = await pickAnyFile();
      if (picked) setFile(picked);
    } catch (e) {
      Alert.alert('Could not open file', errorText(e));
    }
  };

  const current = computed?.key === key ? computed : null;
  const hex = current && 'hex' in current ? current.hex : '';
  const pending = !current && (source === 'text' || file !== null);

  return (
    <>
      <Segmented options={SOURCES} value={source} onChange={onSourceChange} />
      <Segmented options={ALGOS} value={algo} onChange={setAlgo} />

      {source === 'file' ? (
        <Card>
          {file ? (
            <View style={styles.fileRow}>
              <Icon name="file-outline" size={20} color={t.accent} />
              <Text numberOfLines={1} style={styles.fileName}>
                {file.name}
              </Text>
              <Text variant="caption" muted>
                {formatBytes(file.size)}
              </Text>
            </View>
          ) : (
            <Text muted>Pick any file to get its checksum.</Text>
          )}
          {file && file.size > LARGE_FILE_BYTES ? (
            <View style={styles.fileRow}>
              <Icon name="alert-outline" size={18} color={t.danger} />
              <Text variant="caption" style={{ color: t.danger, flex: 1 }}>
                Large file — hashing may take a while.
              </Text>
            </View>
          ) : null}
          <Button
            label={file ? 'Pick another file' : 'Pick file'}
            icon="file-search-outline"
            variant={file ? 'secondary' : 'primary'}
            onPress={pick}
            disabled={pending}
          />
        </Card>
      ) : null}

      {pending ? (
        <Text muted style={styles.center}>
          Calculating…
        </Text>
      ) : null}
      {current && 'error' in current ? (
        <Card>
          <Text style={{ color: t.danger }}>{current.error}</Text>
        </Card>
      ) : null}
      {hex ? (
        <>
          <ResultBox title={algo} value={hex} mono />
          <TextField
            value={expected}
            onChangeText={setExpected}
            placeholder="Compare with expected hash…"
            autoCapitalize="none"
            autoCorrect={false}
            invalid={expected.trim() !== '' && !sameDigest(hex, expected)}
          />
          {expected.trim() ? (
            sameDigest(hex, expected) ? (
              <Text style={{ color: t.success, fontWeight: '600' }}>✓ Match</Text>
            ) : (
              <Text style={{ color: t.danger, fontWeight: '600' }}>✗ Mismatch</Text>
            )
          ) : null}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  fileName: { flex: 1, fontWeight: '500' },
  center: { textAlign: 'center' },
});

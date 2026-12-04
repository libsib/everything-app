import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { pickAnyFile, type OutputFile } from '@/core/media';
import { Button, Card, Icon, OutputCard, spacing, Text, useTheme } from '@/core/ui';

import { type CipherId, cipherInfo, KEY_LENGTH } from '@everything/crypto';
import { readKeyFile, writeKeyFile } from '../lib/fileio';
import { randomBytes } from '../lib/random';

export type LoadedKey = {
  key: Uint8Array;
  /** Where it came from, for display. */
  label: string;
  alg: CipherId;
  created: string;
};

type Props = {
  /** Encrypt can make a new key; decrypt can only load one. */
  canGenerate: boolean;
  cipher: CipherId;
  value: LoadedKey | null;
  onChange: (key: LoadedKey | null) => void;
  disabled?: boolean;
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function KeyFilePanel({ canGenerate, cipher, value, onChange, disabled }: Props) {
  const t = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<OutputFile | null>(null);

  const generate = async () => {
    setError(null);
    try {
      const key = randomBytes(KEY_LENGTH);
      const out = await writeKeyFile(`key-${today()}`, key, cipher);
      setGenerated(out);
      onChange({ key, label: out.name, alg: cipher, created: new Date().toISOString() });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const pick = async () => {
    setError(null);
    try {
      const picked = await pickAnyFile();
      if (!picked) return;
      const parsed = await readKeyFile(picked.uri);
      setGenerated(null);
      onChange({ ...parsed, label: picked.name });
    } catch (e) {
      onChange(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={styles.wrap}>
      {value ? (
        <Card>
          <View style={styles.row}>
            <Icon name="key-variant" size={20} color={t.accent} />
            <View style={styles.grow}>
              <Text numberOfLines={1} style={{ fontWeight: '600' }}>
                {value.label}
              </Text>
              <Text variant="caption" muted>
                256-bit key · made for {cipherInfo(value.alg).label}
                {value.created ? ` · ${value.created.slice(0, 10)}` : ''}
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      <View style={styles.actions}>
        {canGenerate ? (
          <Button
            label="Generate new key"
            icon="key-plus"
            variant={value ? 'secondary' : 'primary'}
            onPress={generate}
            disabled={disabled}
          />
        ) : null}
        <Button
          label={value ? 'Use another key file' : 'Use existing key file'}
          icon="file-key-outline"
          variant="secondary"
          onPress={pick}
          disabled={disabled}
        />
      </View>

      {error ? <Text style={{ color: t.danger }}>{error}</Text> : null}

      {generated && value?.label === generated.name ? (
        <OutputCard
          title="Key file created"
          subtitle="Save it somewhere safe now — you need it to decrypt."
          files={[generated]}
          mimeType="application/json"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
  actions: { gap: spacing.sm },
});

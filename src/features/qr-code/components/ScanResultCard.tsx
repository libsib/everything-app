import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Alert, Linking, Share, StyleSheet, View } from 'react-native';

import { Button, Card, IconButton, radius, spacing, Text, useTheme } from '@/core/ui';

import type { ScanHit } from '../lib/engine';
import { barcodeLabel, parseScan, type ScanAction } from '../lib/parse';

type Props = { hit: ScanHit; onScanAgain: () => void };

export function ScanResultCard({ hit, onScanAgain }: Props) {
  const t = useTheme();
  const parsed = parseScan(hit.data);
  const { action } = parsed;
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (key: string, value: string) => {
    await Clipboard.setStringAsync(value);
    setCopied(key);
  };

  const open = async ({ url }: ScanAction) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Could not open', 'No app on this device can open this.');
    }
  };

  const onAction = (target: ScanAction) => {
    if (!target.confirm) return void open(target);
    Alert.alert('Open this link?', `${target.url}\n\nThis link is not secure (no https).`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open', onPress: () => void open(target) },
    ]);
  };

  const share = () =>
    Share.share({ message: hit.data }).catch((e: unknown) =>
      Alert.alert('Could not share', e instanceof Error ? e.message : String(e)),
    );

  return (
    <Card>
      <View style={styles.header}>
        <Text variant="heading" style={styles.flex}>
          {parsed.title}
        </Text>
        <View style={[styles.badge, { backgroundColor: t.accentSoft }]}>
          <Text variant="caption" style={{ color: t.accent, fontWeight: '600' }}>
            {barcodeLabel(hit.type)}
          </Text>
        </View>
      </View>

      {parsed.fields.map((f) => (
        <View key={f.label} style={[styles.field, { backgroundColor: t.surface }]}>
          <View style={styles.flex}>
            <Text variant="caption" muted>
              {f.label}
            </Text>
            <Text selectable>{f.value}</Text>
          </View>
          <IconButton
            icon={copied === f.label ? 'check' : 'content-copy'}
            label={`Copy ${f.label}`}
            onPress={() => copy(f.label, f.value)}
          />
        </View>
      ))}

      {parsed.kind !== 'url' ? (
        <View style={[styles.raw, { backgroundColor: t.surface }]}>
          {parsed.fields.length ? (
            <Text variant="caption" muted>
              Raw text
            </Text>
          ) : null}
          <Text selectable numberOfLines={parsed.fields.length ? 4 : undefined}>
            {hit.data}
          </Text>
        </View>
      ) : null}

      {action ? (
        <Button label={action.label} icon="open-in-new" onPress={() => onAction(action)} />
      ) : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={copied === 'raw' ? 'Copied' : 'Copy'}
            icon={copied === 'raw' ? 'check' : 'content-copy'}
            variant="secondary"
            onPress={() => copy('raw', hit.data)}
          />
        </View>
        <View style={styles.flex}>
          <Button label="Share" icon="share-variant-outline" variant="secondary" onPress={share} />
        </View>
      </View>
      <Button label="Scan again" icon="qrcode-scan" variant="secondary" onPress={onScanAgain} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: { borderRadius: radius.full, paddingHorizontal: spacing.sm + 2, paddingVertical: 2 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
  },
  raw: { borderRadius: radius.md, padding: spacing.sm + 2, gap: 2 },
  row: { flexDirection: 'row', gap: spacing.sm },
});

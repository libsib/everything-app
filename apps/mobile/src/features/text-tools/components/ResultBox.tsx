import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, View } from 'react-native';

import { Button, Card, radius, spacing, Text, useTheme } from '@/core/ui';

type Props = {
  value: string;
  title?: string;
  /** Monospace, for digests and encoded output. */
  mono?: boolean;
  /** Hide the Share button (e.g. passwords). */
  noShare?: boolean;
};

/** Read-only result with Copy (and Share). */
export function ResultBox({ value, title = 'Result', mono, noShare }: Props) {
  const t = useTheme();
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async () => {
    await Clipboard.setStringAsync(value);
    setCopied(value);
  };

  return (
    <Card>
      <Text variant="label" muted>
        {title.toUpperCase()}
      </Text>
      <ScrollView
        nestedScrollEnabled
        style={[styles.box, { backgroundColor: t.surface }]}
        contentContainerStyle={styles.boxContent}
      >
        <Text selectable style={mono ? styles.mono : undefined}>
          {value || ' '}
        </Text>
      </ScrollView>
      <View style={styles.actions}>
        <View style={styles.cell}>
          <Button
            label={copied === value ? 'Copied' : 'Copy'}
            icon={copied === value ? 'check' : 'content-copy'}
            onPress={copy}
            disabled={!value}
          />
        </View>
        {noShare ? null : (
          <View style={styles.cell}>
            <Button
              label="Share"
              icon="share-variant-outline"
              variant="secondary"
              onPress={() => Share.share({ message: value }).catch(() => {})}
              disabled={!value}
            />
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, maxHeight: 320 },
  boxContent: { padding: spacing.sm + 2 },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 14 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1 },
});

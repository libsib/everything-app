import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, View } from 'react-native';

import { Button, Card, radius, spacing, Text, useTheme } from '@/core/ui';

type Props = { title: string; value: string; mono?: boolean };

/** Read-only text result with Copy and Share. */
export function TextResult({ title, value, mono }: Props) {
  const t = useTheme();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await Clipboard.setStringAsync(value);
    setCopied(true);
  };

  return (
    <Card>
      <Text variant="heading" style={{ color: t.success }}>
        {title}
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
            label={copied ? 'Copied' : 'Copy'}
            icon={copied ? 'check' : 'content-copy'}
            onPress={copy}
            disabled={!value}
          />
        </View>
        <View style={styles.cell}>
          <Button
            label="Share"
            icon="share-variant-outline"
            variant="secondary"
            onPress={() => Share.share({ message: value }).catch(() => {})}
            disabled={!value}
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, maxHeight: 280 },
  boxContent: { padding: spacing.sm + 2 },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 13 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1 },
});

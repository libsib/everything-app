import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Icon, radius, spacing, Text, useTheme } from '@/core/ui';

export type ResultRow = { label: string; value: string; strong?: boolean };

type Props = {
  /** Headline value, shown large. `null` shows the placeholder. */
  headline: string | null;
  headlineLabel: string;
  rows?: readonly ResultRow[];
  /** Plain-text summary copied to the clipboard. */
  copyText?: string;
  /** Shown instead of results when inputs are incomplete. */
  placeholder?: string;
  children?: ReactNode;
};

export function ResultCard({
  headline,
  headlineLabel,
  rows = [],
  copyText,
  placeholder = 'Enter values to see the result',
  children,
}: Props) {
  const t = useTheme();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = () => {
    if (!copyText) return;
    void Clipboard.setStringAsync(copyText);
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };

  if (headline === null) {
    return (
      <Card>
        <Text muted style={styles.placeholder}>
          {placeholder}
        </Text>
      </Card>
    );
  }

  return (
    <Card>
      <View style={[styles.hero, { backgroundColor: t.accentSoft }]}>
        <View style={styles.heroText}>
          <Text variant="caption" muted>
            {headlineLabel}
          </Text>
          <Text selectable style={[styles.heroValue, { color: t.accent }]}>
            {headline}
          </Text>
        </View>
        {copyText ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copied ? 'Copied' : 'Copy result'}
            hitSlop={8}
            onPress={copy}
          >
            <Icon
              name={copied ? 'check' : 'content-copy'}
              size={20}
              color={copied ? t.success : t.muted}
            />
          </Pressable>
        ) : null}
      </View>
      {rows.map((r, i) => (
        <View
          key={r.label}
          style={[
            styles.row,
            i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.border } : null,
          ]}
        >
          <Text muted={!r.strong} style={styles.rowLabel}>
            {r.label}
          </Text>
          <Text selectable style={[styles.rowValue, r.strong ? styles.strong : null]}>
            {r.value}
          </Text>
        </View>
      ))}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  placeholder: { textAlign: 'center', paddingVertical: spacing.sm },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    padding: spacing.md - 2,
  },
  heroText: { flex: 1, gap: 2 },
  heroValue: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowLabel: { flex: 1 },
  rowValue: { flexShrink: 1, fontWeight: '600', textAlign: 'right' },
  strong: { fontWeight: '700' },
});

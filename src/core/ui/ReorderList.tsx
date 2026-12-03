import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from './IconButton';
import { Text } from './Text';
import { cardShadow, radius, spacing, useTheme } from './theme';

type Props<T> = {
  items: readonly T[];
  keyOf: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  onChange: (items: T[]) => void;
  disabled?: boolean;
};

/** Simple list with move up / move down / remove controls (no drag needed). */
export function ReorderList<T>({ items, keyOf, renderItem, onChange, disabled }: Props<T>) {
  const t = useTheme();

  const move = (from: number, to: number) => {
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  return (
    <View style={{ gap: spacing.sm }}>
      {items.map((item, i) => (
        <View
          key={keyOf(item)}
          style={[styles.row, { backgroundColor: t.card, borderColor: t.border }, cardShadow(t)]}
        >
          <View style={[styles.indexPill, { backgroundColor: t.accentSoft }]}>
            <Text variant="caption" style={{ color: t.accent, fontWeight: '700' }}>
              {i + 1}
            </Text>
          </View>
          <View style={styles.content}>{renderItem(item, i)}</View>
          <View style={[styles.controls, { backgroundColor: t.surface }]}>
            <IconButton
              icon="chevron-up"
              label="Move up"
              disabled={disabled || i === 0}
              onPress={() => move(i, i - 1)}
            />
            <IconButton
              icon="chevron-down"
              label="Move down"
              disabled={disabled || i === items.length - 1}
              onPress={() => move(i, i + 1)}
            />
            <IconButton
              icon="close"
              label="Remove"
              disabled={disabled}
              onPress={() => onChange(items.filter((_, j) => j !== i))}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.sm + 2,
  },
  indexPill: {
    width: 26,
    height: 26,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flex: 1, gap: 2 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingHorizontal: 2,
  },
});

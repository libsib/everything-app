import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from './IconButton';
import { radius, spacing, useTheme } from './theme';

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
          style={[styles.row, { backgroundColor: t.card, borderColor: t.border }]}
        >
          <View style={styles.content}>{renderItem(item, i)}</View>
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
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  content: { flex: 1, gap: 2 },
});

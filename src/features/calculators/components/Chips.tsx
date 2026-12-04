import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { Icon, type IconName, radius, spacing, Text, useTheme } from '@/core/ui';

type Option<T extends string> = { value: T; label: string; icon?: IconName };

type Props<T extends string> = {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Smaller chips for in-card choices (rates, tips). */
  compact?: boolean;
  accessibilityLabel?: string;
};

/** Horizontally scrolling single-select chips. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  compact,
  accessibilityLabel,
}: Props<T>) {
  const t = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={styles.scroll}
      contentContainerStyle={styles.row}
      keyboardShouldPersistTaps="handled"
    >
      {options.map((o) => {
        const selected = o.value === value;
        const fg = selected ? t.accentText : t.text;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => [
              styles.chip,
              compact ? styles.compact : null,
              {
                backgroundColor: selected ? t.accent : t.surface,
                borderColor: selected ? t.accent : t.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            {o.icon ? <Icon name={o.icon} size={16} color={fg} /> : null}
            <Text style={{ color: fg, fontWeight: selected ? '700' : '500' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  row: { gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md - 2,
    paddingVertical: spacing.sm,
  },
  compact: { paddingHorizontal: spacing.sm + 4, paddingVertical: 6 },
});

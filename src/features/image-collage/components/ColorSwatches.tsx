import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/core/ui';

type Props = {
  colors: readonly { value: string; label: string }[];
  value: string;
  onChange: (color: string) => void;
  disabled?: boolean;
};

export function ColorSwatches({ colors, value, onChange, disabled }: Props) {
  const t = useTheme();
  return (
    <View style={styles.row}>
      {colors.map((c) => {
        const selected = c.value === value;
        return (
          <Pressable
            key={c.value}
            accessibilityRole="radio"
            accessibilityLabel={c.label}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(c.value)}
            style={[
              styles.ring,
              { borderColor: selected ? t.accent : 'transparent', opacity: disabled ? 0.45 : 1 },
            ]}
          >
            <View style={[styles.dot, { backgroundColor: c.value, borderColor: t.border }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ring: { borderWidth: 2, borderRadius: 999, padding: 3 },
  dot: { width: 32, height: 32, borderRadius: 999, borderWidth: 1 },
});

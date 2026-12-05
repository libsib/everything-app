import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { cardShadow, radius, spacing, useTheme } from './theme';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  options: readonly Option<T>[];
  /** The selected value; one that matches no option selects nothing. */
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Smallest chip width as a share of the row (default 22%, about four per row). */
  minWidth?: `${number}%`;
};

/** Pick one of many options, as wrapping chips (Segmented's look, for longer lists). */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  disabled,
  minWidth = '22%',
}: Props<T>) {
  const t = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: t.surface, borderColor: t.border }]}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => [
              styles.chip,
              { minWidth },
              selected ? [{ backgroundColor: t.card }, cardShadow(t)] : null,
              { opacity: disabled ? 0.45 : pressed ? 0.78 : 1 },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{
                fontWeight: selected ? '700' : '500',
                color: selected ? t.accent : t.text,
                textAlign: 'center',
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xs,
  },
  chip: {
    flexGrow: 1,
    alignItems: 'center',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
});

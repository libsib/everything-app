import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { cardShadow, radius, spacing, useTheme } from './theme';

type Option<T extends string> = { value: T; label: string; hint?: string };

type Props<T extends string> = {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
};

export function Segmented<T extends string>({ options, value, onChange, disabled }: Props<T>) {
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
              styles.option,
              selected ? [styles.selected, { backgroundColor: t.card }, cardShadow(t)] : null,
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
            {o.hint ? (
              <Text variant="caption" muted numberOfLines={1} style={{ textAlign: 'center' }}>
                {o.hint}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xs,
  },
  option: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  selected: {},
});

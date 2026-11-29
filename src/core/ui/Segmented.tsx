import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { radius, spacing, useTheme } from './theme';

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
    <View style={styles.row}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            style={[
              styles.option,
              {
                borderColor: selected ? t.accent : t.border,
                backgroundColor: t.card,
                opacity: disabled ? 0.5 : 1,
              },
            ]}
          >
            <Text style={{ fontWeight: '600' }}>{o.label}</Text>
            {o.hint ? (
              <Text variant="caption" muted>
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
  row: { flexDirection: 'row', gap: spacing.sm },
  option: { flex: 1, borderWidth: 2, borderRadius: radius.md, padding: spacing.sm, gap: 2 },
});

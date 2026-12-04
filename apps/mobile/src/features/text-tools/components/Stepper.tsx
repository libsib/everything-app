import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, radius, spacing, Text, useTheme } from '@/core/ui';

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Bigger jumps on the outer buttons. */
  bigStep?: number;
};

/** − value + row; optional outer −N / +N buttons for big ranges. */
export function Stepper({ label, value, min, max, onChange, bigStep }: Props) {
  const t = useTheme();
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)));

  const btn = (text: string, delta: number) => {
    const disabled = delta < 0 ? value <= min : value >= max;
    return (
      <Pressable
        key={text}
        accessibilityRole="button"
        accessibilityLabel={`${delta > 0 ? 'Increase' : 'Decrease'} ${label} by ${Math.abs(delta)}`}
        disabled={disabled}
        onPress={() => set(value + delta)}
        hitSlop={4}
        style={({ pressed }) => [
          styles.btn,
          {
            backgroundColor: t.surface,
            borderColor: t.border,
            opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
          },
        ]}
      >
        {Math.abs(delta) === 1 ? (
          <Icon name={delta > 0 ? 'plus' : 'minus'} size={18} />
        ) : (
          <Text variant="caption" style={{ fontWeight: '600' }}>
            {text}
          </Text>
        )}
      </Pressable>
    );
  };

  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      {bigStep ? btn(`−${bigStep}`, -bigStep) : null}
      {btn('−', -1)}
      <Text variant="heading" style={styles.value}>
        {value}
      </Text>
      {btn('+', 1)}
      {bigStep ? btn(`+${bigStep}`, bigStep) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { flex: 1 },
  value: { minWidth: 32, textAlign: 'center' },
  btn: {
    minWidth: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
});

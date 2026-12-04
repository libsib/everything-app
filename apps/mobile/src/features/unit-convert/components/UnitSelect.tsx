import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, radius, spacing, Text, useTheme } from '@/core/ui';
import type { Unit } from '@everything/calc/units';

type Props = { label: string; unit: Unit; onPress: () => void };

/** Tappable field showing the current unit; opens the unit picker. */
export function UnitSelect({ label, unit, onPress }: Props) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${unit.name}. Change unit`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.field,
        { backgroundColor: t.bg, borderColor: t.border, opacity: pressed ? 0.78 : 1 },
      ]}
    >
      <View style={styles.text}>
        <Text variant="label" muted>
          {label.toUpperCase()}
        </Text>
        <Text numberOfLines={1}>
          <Text style={{ fontWeight: '700' }}>{unit.symbol}</Text>
          <Text muted> · {unit.name}</Text>
        </Text>
      </View>
      <Icon name="chevron-down" size={20} color={t.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm,
  },
  text: { flex: 1, gap: 2 },
});

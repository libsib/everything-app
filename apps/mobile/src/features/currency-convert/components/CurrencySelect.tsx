import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, radius, spacing, Text, useTheme } from '@/core/ui';
import { currencyFlag, currencyName } from '@everything/calc/currency';

type Props = { label: string; code: string; onPress: () => void; disabled?: boolean };

/** Tappable field showing the current currency; opens the currency picker. */
export function CurrencySelect({ label, code, onPress, disabled }: Props) {
  const t = useTheme();
  const name = currencyName(code);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${name}. Change currency`}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.field,
        { backgroundColor: t.bg, borderColor: t.border, opacity: pressed ? 0.78 : 1 },
      ]}
    >
      <Text style={styles.flag}>{currencyFlag(code)}</Text>
      <View style={styles.text}>
        <Text variant="label" muted>
          {label.toUpperCase()}
        </Text>
        <Text numberOfLines={1}>
          <Text style={{ fontWeight: '700' }}>{code}</Text>
          <Text muted> · {name}</Text>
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
  flag: { fontSize: 24, lineHeight: 30 },
  text: { flex: 1, gap: 2 },
});

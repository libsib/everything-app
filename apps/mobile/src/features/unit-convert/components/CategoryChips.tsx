import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { Icon, type IconName, radius, spacing, Text, useTheme } from '@/core/ui';
import { CATEGORIES, type UnitCategoryId } from '@everything/calc/units';

const ICONS: Record<UnitCategoryId, IconName> = {
  length: 'ruler',
  weight: 'weight-kilogram',
  temperature: 'thermometer',
  area: 'vector-square',
  volume: 'cup-water',
  speed: 'speedometer',
  data: 'database',
  time: 'clock-outline',
  pressure: 'gauge',
  energy: 'lightning-bolt',
  fuel: 'gas-station',
  angle: 'angle-acute',
};

type Props = { value: UnitCategoryId; onChange: (id: UnitCategoryId) => void };

export function CategoryChips({ value, onChange }: Props) {
  const t = useTheme();
  return (
    <ScrollView
      horizontal
      style={styles.scroll}
      accessibilityRole="tablist"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {CATEGORIES.map((c) => {
        const selected = c.id === value;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(c.id)}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: selected ? t.accentSoft : t.card,
                borderColor: selected ? t.accent : t.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Icon name={ICONS[c.id]} size={16} color={selected ? t.accent : t.muted} />
            <Text
              variant="caption"
              style={{ color: selected ? t.accent : t.text, fontWeight: '600' }}
            >
              {c.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Bleed past the page padding so chips scroll off the real screen edge.
  scroll: { marginHorizontal: -spacing.md, flexGrow: 0 },
  row: { gap: spacing.sm, paddingVertical: 2, paddingHorizontal: spacing.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 8,
  },
});

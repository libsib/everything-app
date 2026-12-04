import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { radius, spacing, Text, useTheme } from '@/core/ui';
import { cellRect, fitCanvas, type AspectId, type Layout } from '@everything/media/image/collage';

const THUMB = 56;

type Props = {
  layouts: readonly Layout[];
  value: string;
  aspect: AspectId;
  onChange: (id: string) => void;
  disabled?: boolean;
};

/** Horizontal strip of mini layout diagrams. */
export function LayoutPicker({ layouts, value, aspect, onChange, disabled }: Props) {
  const t = useTheme();
  const box = fitCanvas(aspect, THUMB, THUMB);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {layouts.map((l) => {
        const selected = l.id === value;
        return (
          <Pressable
            key={l.id}
            accessibilityRole="radio"
            accessibilityLabel={l.label}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(l.id)}
            style={[
              styles.option,
              {
                borderColor: selected ? t.accent : t.border,
                backgroundColor: t.card,
                opacity: disabled ? 0.45 : 1,
              },
            ]}
          >
            <View style={styles.thumbBox}>
              <View style={{ width: box.width, height: box.height }}>
                {l.cells.map((c, i) => (
                  <View
                    key={i}
                    style={[
                      styles.thumbCell,
                      cellRect(c, box.width, box.height, 3),
                      { backgroundColor: selected ? t.accent : t.muted },
                    ]}
                  />
                ))}
              </View>
            </View>
            <Text
              variant="caption"
              numberOfLines={1}
              style={{ color: selected ? t.accent : t.text, fontWeight: selected ? '700' : '500' }}
            >
              {l.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  option: {
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: 2,
    borderRadius: radius.md,
    padding: spacing.sm,
    minWidth: 84,
  },
  thumbBox: { width: THUMB, height: THUMB, alignItems: 'center', justifyContent: 'center' },
  thumbCell: { position: 'absolute', borderRadius: 2, opacity: 0.8 },
});

import { Image, Pressable, StyleSheet, View } from 'react-native';

import { Icon, radius, spacing, Text, useTheme } from '@/core/ui';

import type { Thumb } from '../lib/thumbnails';

type Props = {
  count: number;
  thumbs: readonly Thumb[];
  selected: ReadonlySet<number>;
  onToggle: (index: number) => void;
  disabled?: boolean;
};

export function PageGrid({ count, thumbs, selected, onToggle, disabled }: Props) {
  const t = useTheme();
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }, (_, i) => {
        const isSelected = selected.has(i);
        const thumb = thumbs[i];
        return (
          <Pressable
            key={i}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isSelected, disabled }}
            accessibilityLabel={`Page ${i + 1}`}
            disabled={disabled}
            onPress={() => onToggle(i)}
            style={[
              styles.cell,
              { borderColor: isSelected ? t.accent : t.border, backgroundColor: t.card },
            ]}
          >
            {thumb ? (
              <Image source={{ uri: thumb.uri }} style={styles.thumb} resizeMode="contain" />
            ) : (
              <View style={[styles.thumb, styles.placeholder]}>
                <Icon name="file-outline" color={t.muted} />
              </View>
            )}
            <View style={styles.footer}>
              <Text variant="caption">{i + 1}</Text>
              {isSelected && <Icon name="check-circle" size={16} color={t.accent} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: { width: '31%', borderWidth: 2, borderRadius: radius.sm, padding: 4, gap: 4 },
  thumb: { width: '100%', aspectRatio: 0.71 },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});

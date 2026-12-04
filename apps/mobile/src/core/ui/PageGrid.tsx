import { Image, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from './Icon';
import { Text } from './Text';
import { cardShadow, radius, spacing, useTheme } from './theme';

export type PageGridThumb = { uri: string; width: number; height: number };

type Props = {
  count: number;
  thumbs: readonly PageGridThumb[];
  selected?: ReadonlySet<number>;
  onToggle?: (index: number) => void;
  /** Optional clockwise preview rotation in degrees per page (0 / 90 / 180 / 270). */
  rotationAt?: (index: number) => number;
  /** Optional badge label shown on the right of the page footer (e.g. "+90°"). */
  badgeAt?: (index: number) => string | undefined;
  disabled?: boolean;
};

export function PageGrid({
  count,
  thumbs,
  selected,
  onToggle,
  rotationAt,
  badgeAt,
  disabled,
}: Props) {
  const t = useTheme();
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }, (_, i) => {
        const isSelected = selected?.has(i) ?? false;
        const thumb = thumbs[i];
        const rotation = rotationAt?.(i) ?? 0;
        const badge = badgeAt?.(i);
        const highlighted = isSelected || rotation !== 0;

        return (
          <Pressable
            key={i}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: highlighted, disabled }}
            accessibilityLabel={`Page ${i + 1}`}
            disabled={disabled || !onToggle}
            onPress={() => onToggle?.(i)}
            style={({ pressed }) => [
              styles.cell,
              {
                borderColor: highlighted ? t.accent : t.border,
                backgroundColor: t.card,
                opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
              },
              cardShadow(t),
            ]}
          >
            <View style={[styles.thumbWell, { backgroundColor: t.surface }]}>
              {thumb ? (
                <Image
                  source={{ uri: thumb.uri }}
                  style={[
                    styles.thumb,
                    rotation ? { transform: [{ rotate: `${rotation}deg` }] } : undefined,
                  ]}
                  resizeMode="contain"
                />
              ) : (
                <View style={[styles.thumb, styles.placeholder]}>
                  <Icon name="file-outline" color={t.muted} />
                </View>
              )}
            </View>
            <View style={styles.footer}>
              <Text variant="caption" style={{ fontWeight: highlighted ? '600' : '500' }}>
                {i + 1}
              </Text>
              {badge ? (
                <View style={[styles.pillBadge, { backgroundColor: t.accentSoft }]}>
                  <Text variant="caption" style={{ color: t.accent, fontWeight: '700' }}>
                    {badge}
                  </Text>
                </View>
              ) : isSelected ? (
                <Icon name="check-circle" size={16} color={t.accent} />
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: { width: '31.5%', borderWidth: 1.5, borderRadius: radius.md, padding: 5, gap: 5 },
  thumbWell: { borderRadius: radius.sm - 2, overflow: 'hidden' },
  thumb: { width: '100%', aspectRatio: 0.71 },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pillBadge: { borderRadius: radius.sm, paddingHorizontal: 5, paddingVertical: 1 },
});

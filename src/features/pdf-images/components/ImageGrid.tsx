import { Image, Pressable, StyleSheet, View } from 'react-native';

import { cardShadow, Icon, radius, spacing, Text, useTheme } from '@/core/ui';
import { formatBytes } from '@/core/utils/format';

import { FORMAT_INFO, type ImageItem } from '../lib/output';

function pagesLabel(pages: readonly number[]): string {
  if (pages.length === 1) return `p. ${pages[0]}`;
  if (pages.length <= 3) return `p. ${pages.join(', ')}`;
  return `p. ${pages.slice(0, 2).join(', ')} +${pages.length - 2}`;
}

type Props = {
  items: readonly ImageItem[];
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  disabled?: boolean;
};

export function ImageGrid({ items, selected, onToggle, disabled }: Props) {
  const t = useTheme();
  return (
    <View style={styles.grid}>
      {items.map((item) => {
        const isSelected = selected.has(item.id);
        const info = FORMAT_INFO[item.format];
        const warn = item.format === 'jp2' ? 'JP2' : item.cmyk ? 'CMYK' : null;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isSelected, disabled }}
            accessibilityLabel={`${info.label} image, ${item.width} by ${item.height}, ${pagesLabel(item.pages)}`}
            disabled={disabled}
            onPress={() => onToggle(item.id)}
            style={({ pressed }) => [
              styles.cell,
              {
                borderColor: isSelected ? t.accent : t.border,
                backgroundColor: t.card,
                opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
              },
              cardShadow(t),
            ]}
          >
            <View style={[styles.thumbWell, { backgroundColor: t.surface }]}>
              {item.format === 'jp2' ? (
                <View style={[styles.thumb, styles.placeholder]}>
                  <Icon name="image-off-outline" color={t.muted} />
                  <Text variant="caption" muted>
                    No preview
                  </Text>
                </View>
              ) : (
                <Image
                  source={{ uri: item.file.uri }}
                  style={styles.thumb}
                  resizeMode="contain"
                  resizeMethod="resize"
                />
              )}
              {isSelected ? (
                <View style={[styles.check, { backgroundColor: t.card }]}>
                  <Icon name="check-circle" size={18} color={t.accent} />
                </View>
              ) : null}
            </View>
            <Text variant="caption" numberOfLines={1} style={{ fontWeight: '600' }}>
              {item.width}×{item.height}
            </Text>
            <Text variant="caption" muted numberOfLines={1}>
              {info.label} · {formatBytes(item.file.size)}
            </Text>
            <View style={styles.footer}>
              <Text variant="caption" muted numberOfLines={1} style={{ flexShrink: 1 }}>
                {pagesLabel(item.pages)}
              </Text>
              {warn ? (
                <View style={[styles.pill, { backgroundColor: t.dangerSoft }]}>
                  <Text variant="caption" style={{ color: t.danger, fontWeight: '700' }}>
                    {warn}
                  </Text>
                </View>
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
  cell: { width: '31.5%', borderWidth: 1.5, borderRadius: radius.md, padding: 5, gap: 2 },
  thumbWell: { borderRadius: radius.sm - 2, overflow: 'hidden', marginBottom: 3 },
  thumb: { width: '100%', aspectRatio: 1 },
  placeholder: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  check: { position: 'absolute', top: 4, right: 4, borderRadius: radius.full },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  pill: { borderRadius: radius.sm, paddingHorizontal: 4, paddingVertical: 1 },
});

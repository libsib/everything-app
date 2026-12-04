import type { Ref } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/core/ui';
import { cellRect, designScale, type Cell } from '@everything/media/image/collage';

import type { CanvasViewRef } from '../lib/engine';

type Props = {
  cells: readonly Cell[];
  uris: readonly string[];
  width: number;
  height: number;
  /** Gap and corner radius in design units (see DESIGN_SHORT_EDGE). */
  spacing: number;
  radius: number;
  background: string;
  selected?: number | null;
  onCellPress?: (index: number) => void;
  onImageLoadEnd?: () => void;
  ref?: Ref<CanvasViewRef>;
};

/** The composed collage: each photo center-cropped into its cell. Also used for export. */
export function CollageCanvas({
  cells,
  uris,
  width,
  height,
  spacing,
  radius,
  background,
  selected,
  onCellPress,
  onImageLoadEnd,
  ref,
}: Props) {
  const t = useTheme();
  const scale = designScale(width, height);
  const gap = spacing * scale;

  return (
    <View
      ref={ref}
      collapsable={false}
      style={{ width, height, backgroundColor: background, overflow: 'hidden' }}
    >
      {cells.map((cell, i) => {
        const rect = cellRect(cell, width, height, gap);
        const r = Math.min(radius * scale, rect.width / 2, rect.height / 2);
        const uri = uris[i];
        return (
          <Pressable
            key={i}
            disabled={!onCellPress}
            accessibilityRole={onCellPress ? 'button' : undefined}
            accessibilityLabel={onCellPress ? `Photo ${i + 1}` : undefined}
            accessibilityState={onCellPress ? { selected: selected === i } : undefined}
            onPress={() => onCellPress?.(i)}
            style={[
              styles.cell,
              { ...rect, borderRadius: r, backgroundColor: uri ? undefined : t.surface },
            ]}
          >
            {uri ? (
              <Image
                source={{ uri }}
                resizeMode="cover"
                onLoadEnd={onImageLoadEnd}
                style={[StyleSheet.absoluteFill, { borderRadius: r }]}
              />
            ) : null}
            {selected === i ? (
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  styles.selected,
                  { borderRadius: r, borderColor: t.accent },
                ]}
              />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { position: 'absolute', overflow: 'hidden' },
  selected: { borderWidth: 3 },
});

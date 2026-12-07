import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { columnName, type Sheet } from '@everything/docs/sheets';

import { useTheme, type Theme } from '@/core/ui';

const ROW_H = 32;
const NUM_W = 52;
const SAMPLE_ROWS = 300;

/** Column widths from the text in the first rows (long cells are cut with "…"). */
function columnWidths(sheet: Sheet): number[] {
  const widths = Array.from({ length: sheet.columns }, () => 56);
  for (const row of sheet.rows.slice(0, SAMPLE_ROWS)) {
    row.forEach((cell, c) => {
      widths[c] = Math.max(widths[c], Math.min(cell.length * 7.5 + 16, 240));
    });
  }
  return widths;
}

type RowProps = { cells: readonly string[]; index: number; widths: readonly number[]; t: Theme };

const Row = memo(function Row({ cells, index, widths, t }: RowProps) {
  return (
    <View style={[styles.row, { backgroundColor: t.card, borderColor: t.border }]}>
      <Text
        style={[styles.num, { color: t.muted, backgroundColor: t.surface, borderColor: t.border }]}
      >
        {index + 1}
      </Text>
      {cells.map((cell, c) => (
        <Text
          key={c}
          numberOfLines={1}
          style={[styles.cell, { width: widths[c], color: t.text, borderColor: t.border }]}
        >
          {cell}
        </Text>
      ))}
    </View>
  );
});

/**
 * A sheet as a grid: column letters stay on top, the first row sticks while scrolling, rows are
 * virtualized (sheets can have 20 000 rows) and the whole grid scrolls sideways.
 */
export function SheetGrid({ sheet }: { sheet: Sheet }) {
  const t = useTheme();
  const [height, setHeight] = useState(0);
  const widths = useMemo(() => columnWidths(sheet), [sheet]);
  const total = NUM_W + widths.reduce((a, b) => a + b, 0);

  const renderItem = useCallback(
    ({ item, index }: { item: string[]; index: number }) => (
      <Row cells={item} index={index} widths={widths} t={t} />
    ),
    [widths, t],
  );

  return (
    <View style={styles.root} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 && (
        <ScrollView horizontal bounces={false}>
          <View style={{ width: total, height }}>
            <View style={[styles.row, { backgroundColor: t.surface, borderColor: t.border }]}>
              <View style={[styles.num, { borderColor: t.border }]} />
              {widths.map((w, c) => (
                <Text
                  key={c}
                  style={[
                    styles.cell,
                    styles.letter,
                    { width: w, color: t.muted, borderColor: t.border },
                  ]}
                >
                  {columnName(c)}
                </Text>
              ))}
            </View>
            <FlatList
              style={styles.root}
              data={sheet.rows}
              renderItem={renderItem}
              keyExtractor={(_, i) => String(i)}
              getItemLayout={(_, index) => ({ length: ROW_H, offset: ROW_H * index, index })}
              stickyHeaderIndices={sheet.rows.length > 1 ? [0] : undefined}
              initialNumToRender={30}
              maxToRenderPerBatch={30}
              windowSize={7}
            />
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', height: ROW_H, borderBottomWidth: StyleSheet.hairlineWidth },
  num: {
    width: NUM_W,
    textAlign: 'center',
    lineHeight: ROW_H,
    fontSize: 12,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  cell: {
    paddingHorizontal: 6,
    lineHeight: ROW_H,
    fontSize: 13,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  letter: { textAlign: 'center', fontSize: 12, fontWeight: '600' },
});

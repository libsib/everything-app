import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';
import { baseNameOf } from '@everything/docs';
import type { Workbook } from '@everything/docs/sheets';
import {
  sheetsToPdf,
  type Orientation,
  type PageSize,
  type TextSize,
} from '@everything/docs/to-pdf';

import {
  ConvertStatus,
  DocInput,
  loadWorkbook,
  ORIENTATIONS,
  PAGE_SIZES,
  TEXT_SIZES,
  useConversion,
  useDocInput,
} from '@/core/docs';
import { errorMessage, savePdf } from '@/core/pdf';
import { Button, Card, Icon, Screen, Segmented, spacing, Text, useTheme } from '@/core/ui';

import { manifest } from '../manifest';

type Loaded = { uri: string; book?: Workbook; error?: string; left: Set<number> };

export function ExcelToPdfScreen() {
  const t = useTheme();
  const conversion = useConversion();
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [orientation, setOrientation] = useState<Orientation>('landscape');
  const [textSize, setTextSize] = useState<TextSize>('medium');
  const [headerRow, setHeaderRow] = useState(true);
  const { busy, reset } = conversion;
  const input = useDocInput(['sheet'], reset);
  const file = input.file;

  // The workbook is read as soon as a file is chosen, to list its sheets. `left` holds the
  // sheets the user unticked.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    if (!file) return;
    let live = true;
    loadWorkbook(file.uri).then(
      (book) => live && setLoaded({ uri: file.uri, book, left: new Set() }),
      (e) => live && setLoaded({ uri: file.uri, error: errorMessage(e), left: new Set() }),
    );
    return () => {
      live = false;
    };
  }, [file]);
  const current = loaded && file && loaded.uri === file.uri ? loaded : null;
  const book = current?.book ?? null;
  const reading = Boolean(file && !current);
  const picked = book ? book.sheets.map((_, i) => i).filter((i) => !current?.left.has(i)) : [];

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      reset();
    };

  const toggleSheet = (i: number) => {
    reset();
    setLoaded((prev) => {
      if (!prev) return prev;
      const left = new Set(prev.left);
      if (left.has(i)) left.delete(i);
      else left.add(i);
      return { ...prev, left };
    });
  };

  const convert = () => {
    if (!file || !book) return;
    conversion.run(async ({ signal, onProgress }) => {
      const result = await sheetsToPdf(book, baseNameOf(file.name), {
        pageSize,
        orientation,
        textSize,
        headerRow,
        sheets: picked,
        onProgress,
        signal,
      });
      const out = await savePdf(result.doc, `${baseNameOf(file.name)}.pdf`);
      return { ...result, file: out, skippedImages: 0 };
    });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />
      <Text muted>
        Turns a spreadsheet into a PDF table. Wide sheets continue on more pages; formatting and
        charts aren’t kept.
      </Text>
      <DocInput input={input} chooseLabel="Choose spreadsheet" disabled={busy || reading} />

      {reading && <ActivityIndicator />}
      {current?.error && (
        <Card>
          <Text style={{ color: t.danger }}>{current.error}</Text>
        </Card>
      )}

      {book && (
        <>
          {book.sheets.length > 1 && (
            <>
              <Text variant="heading">Sheets</Text>
              <Card>
                {book.sheets.map((sheet, i) => {
                  const on = !current?.left.has(i);
                  return (
                    <Pressable
                      key={i}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on, disabled: busy }}
                      disabled={busy}
                      onPress={() => toggleSheet(i)}
                      style={styles.row}
                    >
                      <Icon
                        name={on ? 'checkbox-marked' : 'checkbox-blank-outline'}
                        color={on ? t.accent : t.muted}
                      />
                      <Text style={styles.flex} numberOfLines={1}>
                        {sheet.name || `Sheet ${i + 1}`}
                      </Text>
                      <Text variant="caption" muted>
                        {sheet.rows.length} rows
                      </Text>
                    </Pressable>
                  );
                })}
              </Card>
            </>
          )}

          <Text variant="heading">Page size</Text>
          <Segmented
            options={PAGE_SIZES}
            value={pageSize}
            onChange={change(setPageSize)}
            disabled={busy}
          />
          <Text variant="heading">Orientation</Text>
          <Segmented
            options={ORIENTATIONS}
            value={orientation}
            onChange={change(setOrientation)}
            disabled={busy}
          />
          <Text variant="heading">Text size</Text>
          <Segmented
            options={TEXT_SIZES}
            value={textSize}
            onChange={change(setTextSize)}
            disabled={busy}
          />
          <View style={styles.row}>
            <Text style={styles.flex}>First row is a header (repeat on each page)</Text>
            <Switch
              value={headerRow}
              onValueChange={change(setHeaderRow)}
              disabled={busy}
              accessibilityLabel="First row is a header"
            />
          </View>

          <Button label="Convert to PDF" onPress={convert} disabled={busy || picked.length === 0} />
          <ConvertStatus conversion={conversion} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  flex: { flex: 1 },
});

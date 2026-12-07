import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import type { FileKind } from '@everything/docs';
import { MAX_COLUMNS, MAX_ROWS, type Workbook } from '@everything/docs/sheets';

import {
  FullScreenButton,
  loadWorkbook,
  OpenAnotherButton,
  ReaderFrame,
  useImmersive,
  useOpenDoc,
  ViewerStart,
  type RecentDoc,
} from '@/core/docs';
import { errorMessage } from '@/core/pdf';
import { Chips, spacing, Text, useTheme } from '@/core/ui';

import { SheetGrid } from '../components/SheetGrid';
import { manifest } from '../manifest';

const KINDS: readonly FileKind[] = ['sheet'];

export function SheetViewerScreen() {
  const open = useOpenDoc(KINDS);
  if (!open.current) {
    return (
      <>
        <Stack.Screen options={{ title: manifest.title, headerRight: undefined }} />
        <ViewerStart
          kinds={KINDS}
          hint="Open Excel (.xlsx, .xls), OpenDocument (.ods), CSV and TSV files. Values are shown as Excel displays them; formatting and charts aren't kept."
          chooseLabel="Choose spreadsheet"
          doc={open}
        />
      </>
    );
  }
  return <SheetView key={open.current.key} file={open.current} open={open} />;
}

function SheetView({ file, open }: { file: RecentDoc; open: ReturnType<typeof useOpenDoc> }) {
  const t = useTheme();
  const { close, setError, save } = open;
  const immersive = useImmersive();
  const [book, setBook] = useState<Workbook | null>(null);
  const [sheet, setSheet] = useState(file.position?.sheet ?? 0);

  useEffect(() => {
    let live = true;
    loadWorkbook(file.uri).then(
      (b) => live && setBook(b),
      (e) => {
        if (!live) return;
        setError(errorMessage(e, 'Could not open this file.'));
        close();
      },
    );
    return () => {
      live = false;
    };
  }, [file, setError, close]);

  const index = book ? Math.min(sheet, book.sheets.length - 1) : 0;
  const shown = book?.sheets[index];

  return (
    <ReaderFrame
      immersive={immersive}
      background={t.bg}
      toolbar={
        <>
          {book && book.sheets.length > 1 ? (
            <ScrollView horizontal style={styles.flex} showsHorizontalScrollIndicator={false}>
              <Chips
                options={book.sheets.map((s, i) => ({
                  value: String(i),
                  label: s.name || `Sheet ${i + 1}`,
                }))}
                value={String(index)}
                onChange={(v) => {
                  setSheet(Number(v));
                  save({ sheet: Number(v) });
                }}
                minWidth="0%"
              />
            </ScrollView>
          ) : (
            <Text muted numberOfLines={1} style={styles.flex}>
              {shown?.name ?? ''}
            </Text>
          )}
          <FullScreenButton immersive={immersive} />
        </>
      }
    >
      <Stack.Screen
        options={{
          title: file.name,
          headerRight: () => <OpenAnotherButton onPress={close} />,
        }}
      />
      {!shown ? (
        <ActivityIndicator style={styles.loading} />
      ) : (
        <>
          {shown.truncated && (
            <Text variant="caption" muted style={styles.note}>
              {`This sheet is large: only the first ${MAX_ROWS.toLocaleString()} rows and ${MAX_COLUMNS} columns are shown.`}
            </Text>
          )}
          {shown.rows.length === 0 ? (
            <Text muted style={styles.note}>
              This sheet is empty.
            </Text>
          ) : (
            <View style={styles.flex}>
              <SheetGrid key={index} sheet={shown} />
            </View>
          )}
        </>
      )}
    </ReaderFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  note: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  loading: { marginTop: 48 },
});

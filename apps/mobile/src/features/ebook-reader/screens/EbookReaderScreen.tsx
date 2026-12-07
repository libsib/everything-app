import { Stack } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { FileKind } from '@everything/docs';

import {
  BlockList,
  FontSizeButtons,
  FullScreenButton,
  OpenAnotherButton,
  READING_THEMES,
  ReaderFrame,
  useImmersive,
  useLoadedDoc,
  useOpenDoc,
  useReadingSettings,
  useResourceFiles,
  ViewerStart,
  type ReadingThemeName,
  type RecentDoc,
} from '@/core/docs';
import { IconButton, Text, useTheme } from '@/core/ui';

import { ChapterSheet } from '../components/ChapterSheet';
import { manifest } from '../manifest';

const KINDS: readonly FileKind[] = ['epub', 'cbz'];
const THEME_ORDER: readonly ReadingThemeName[] = ['light', 'sepia', 'dark'];
const THEME_LABEL: Record<ReadingThemeName, string> = {
  light: 'Light',
  sepia: 'Sepia',
  dark: 'Dark',
};

export function EbookReaderScreen() {
  const open = useOpenDoc(KINDS);
  if (!open.current) {
    return (
      <>
        <Stack.Screen options={{ title: manifest.title, headerRight: undefined }} />
        <ViewerStart
          kinds={KINDS}
          hint="Read EPUB books and CBZ comics on your phone. Books with DRM can't be opened."
          chooseLabel="Choose book or comic"
          doc={open}
        />
      </>
    );
  }
  return <BookView key={open.current.key} file={open.current} open={open} />;
}

function BookView({ file, open }: { file: RecentDoc; open: ReturnType<typeof useOpenDoc> }) {
  const t = useTheme();
  const { close, setError, save } = open;
  const settings = useReadingSettings();
  const immersive = useImmersive();
  // Opens where it was left: the saved chapter, scrolled to the saved block (once).
  const [section, setSection] = useState(file.position?.section ?? 0);
  const [restoreBlock, setRestoreBlock] = useState(file.position?.block);
  const [contentsOpen, setContentsOpen] = useState(false);

  const onError = useCallback(
    (message: string) => {
      setError(message);
      close();
    },
    [setError, close],
  );
  const doc = useLoadedDoc(file, onError);
  const images = useResourceFiles(doc);

  const goTo = useCallback(
    (index: number) => {
      setSection(index);
      setRestoreBlock(undefined);
      save({ section: index, block: 0 });
    },
    [save],
  );
  const onFirstVisible = useCallback((block: number) => save({ section, block }), [save, section]);

  const comic = file.kind === 'cbz';
  const theme = comic ? READING_THEMES.dark : settings.theme;
  const count = doc?.sections.length ?? 0;
  const index = Math.min(section, Math.max(0, count - 1));
  const nextTheme = THEME_ORDER[(THEME_ORDER.indexOf(settings.themeName) + 1) % THEME_ORDER.length];
  const where = comic ? `Page ${index + 1} / ${count}` : `${index + 1} / ${count}`;

  return (
    <ReaderFrame
      immersive={immersive}
      background={theme.bg}
      toolbar={
        <>
          {!comic && (
            <>
              <IconButton
                icon="palette-outline"
                label={`Reading theme: ${THEME_LABEL[settings.themeName]}. Switch to ${THEME_LABEL[nextTheme]}`}
                onPress={() => settings.update({ theme: nextTheme })}
              />
              <FontSizeButtons settings={settings} />
            </>
          )}
          <View style={styles.flex} />
          <FullScreenButton immersive={immersive} />
        </>
      }
      bottomBar={
        doc && (
          <>
            <IconButton
              icon="chevron-left"
              label={comic ? 'Previous page' : 'Previous chapter'}
              disabled={index === 0}
              onPress={() => goTo(index - 1)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Contents. ${comic ? 'Page' : 'Chapter'} ${index + 1} of ${count}`}
              onPress={() => setContentsOpen(true)}
              style={styles.flex}
            >
              {!comic && (
                <Text numberOfLines={1} style={styles.center}>
                  {doc.sections[index]?.title || 'Contents'}
                </Text>
              )}
              <Text variant="caption" style={[styles.center, { color: t.muted }]}>
                {where}
              </Text>
            </Pressable>
            <IconButton
              icon="chevron-right"
              label={comic ? 'Next page' : 'Next chapter'}
              disabled={index >= count - 1}
              onPress={() => goTo(index + 1)}
            />
          </>
        )
      }
    >
      <Stack.Screen
        options={{
          title: doc?.title ?? file.name,
          headerRight: () => <OpenAnotherButton onPress={close} />,
        }}
      />
      {doc ? (
        <>
          <BlockList
            key={index}
            blocks={doc.sections[index]?.blocks ?? []}
            fontSize={settings.fontSize}
            theme={theme}
            images={images}
            compact={comic}
            initialBlock={restoreBlock}
            onFirstVisible={onFirstVisible}
          />
          <ChapterSheet
            visible={contentsOpen}
            titles={doc.sections.map((s, i) => s.title || `${comic ? 'Page' : 'Chapter'} ${i + 1}`)}
            current={index}
            onPick={(i) => {
              setContentsOpen(false);
              goTo(i);
            }}
            onClose={() => setContentsOpen(false)}
          />
        </>
      ) : (
        <ActivityIndicator style={styles.loading} />
      )}
    </ReaderFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  loading: { marginTop: 48 },
});

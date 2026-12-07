import { Stack } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { FileKind } from '@everything/docs';

import {
  BlockList,
  FontSizeButtons,
  FullScreenButton,
  OpenAnotherButton,
  ReaderFrame,
  useImmersive,
  useLoadedDoc,
  useOpenDoc,
  useReadingSettings,
  useResourceFiles,
  ViewerStart,
  type RecentDoc,
} from '@/core/docs';

import { manifest } from '../manifest';

const KINDS: readonly FileKind[] = ['docx', 'markdown', 'html', 'text'];

export function DocViewerScreen() {
  const open = useOpenDoc(KINDS);
  if (!open.current) {
    return (
      <>
        <Stack.Screen options={{ title: manifest.title, headerRight: undefined }} />
        <ViewerStart
          kinds={KINDS}
          hint="Open Word (.docx), Markdown, HTML and text files. Web pages are shown without scripts, styles or remote images."
          chooseLabel="Choose document"
          doc={open}
        />
      </>
    );
  }
  return <DocView key={open.current.key} file={open.current} open={open} />;
}

function DocView({ file, open }: { file: RecentDoc; open: ReturnType<typeof useOpenDoc> }) {
  const { close, setError, save } = open;
  const settings = useReadingSettings();
  const immersive = useImmersive();
  const onError = useCallback(
    (message: string) => {
      setError(message);
      close();
    },
    [setError, close],
  );
  const doc = useLoadedDoc(file, onError);
  const images = useResourceFiles(doc);
  const blocks = useMemo(() => doc?.sections.flatMap((s) => s.blocks) ?? [], [doc]);
  const onFirstVisible = useCallback((block: number) => save({ block }), [save]);
  const { theme, fontSize } = settings;

  return (
    <ReaderFrame
      immersive={immersive}
      background={theme.bg}
      toolbar={
        <>
          <FontSizeButtons settings={settings} />
          <View style={styles.flex} />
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
      {doc ? (
        <BlockList
          blocks={blocks}
          fontSize={fontSize}
          theme={theme}
          images={images}
          initialBlock={file.position?.block}
          onFirstVisible={onFirstVisible}
          header={
            <View style={styles.titleBox}>
              <Text style={[styles.title, { color: theme.text, fontSize: fontSize * 1.7 }]}>
                {doc.title}
              </Text>
              {doc.author ? (
                <Text style={{ color: theme.muted, fontSize }}>{doc.author}</Text>
              ) : null}
            </View>
          }
        />
      ) : (
        <ActivityIndicator style={styles.loading} />
      )}
    </ReaderFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleBox: { marginBottom: 16, gap: 4 },
  title: { fontWeight: '700' },
  loading: { marginTop: 48 },
});

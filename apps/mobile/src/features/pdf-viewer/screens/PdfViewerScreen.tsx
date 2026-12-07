import { Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { FileKind } from '@everything/docs';

import {
  FullScreenButton,
  OpenAnotherButton,
  ReaderFrame,
  useImmersive,
  useOpenDoc,
  ViewerStart,
  type RecentDoc,
} from '@/core/docs';
import { errorMessage, PdfPasswordError } from '@/core/pdf';
import { IconButton, PasswordPrompt, Screen, useTheme } from '@/core/ui';

import { PageJump } from '../components/PageJump';
import { PdfPages } from '../components/PdfPages';
import { openPdf, releasePdf, type ViewablePdf } from '../lib/pages';
import { manifest } from '../manifest';

const KINDS: readonly FileKind[] = ['pdf'];
const ZOOMS = [1, 1.5, 2, 3] as const;

export function PdfViewerScreen() {
  const open = useOpenDoc(KINDS);
  if (!open.current) {
    return (
      <>
        <Stack.Screen options={{ title: manifest.title, headerRight: undefined }} />
        <ViewerStart
          kinds={KINDS}
          hint="Read PDFs page by page. Zoom in, and jump to any page."
          chooseLabel="Choose PDF"
          doc={open}
        />
      </>
    );
  }
  return <PdfView key={open.current.key} file={open.current} open={open} />;
}

function PdfView({ file, open }: { file: RecentDoc; open: ReturnType<typeof useOpenDoc> }) {
  const t = useTheme();
  const { close, setError, save } = open;
  const immersive = useImmersive();
  const [pdf, setPdf] = useState<ViewablePdf | null>(null);
  const [locked, setLocked] = useState<{ wrongPassword: boolean } | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [zoomStep, setZoomStep] = useState(0);
  const [page, setPage] = useState(file.position?.page ?? 0);
  const [jump, setJump] = useState({ page: 0, seq: 0 });
  const [viewport, setViewport] = useState<{ width: number; height: number } | null>(null);

  const fail = useCallback(
    (e: unknown) => {
      setError(errorMessage(e, 'Could not open this PDF.'));
      close();
    },
    [setError, close],
  );

  useEffect(() => {
    let live = true;
    openPdf(file.uri).then(
      (p) => live && setPdf(p),
      (e) => {
        if (!live) return;
        if (e instanceof PdfPasswordError) setLocked({ wrongPassword: false });
        else fail(e);
      },
    );
    return () => {
      live = false;
    };
  }, [file, fail]);

  // The unlocked temporary copy is deleted when the viewer moves on.
  useEffect(() => () => releasePdf(pdf), [pdf]);

  const unlock = async (password: string) => {
    setUnlocking(true);
    try {
      setPdf(await openPdf(file.uri, password));
      setLocked(null);
    } catch (e) {
      if (e instanceof PdfPasswordError) setLocked({ wrongPassword: true });
      else fail(e);
    } finally {
      setUnlocking(false);
    }
  };

  const onPageChange = useCallback(
    (p: number) => {
      setPage(p);
      save({ page: p });
    },
    [save],
  );

  const header = (
    <Stack.Screen
      options={{ title: file.name, headerRight: () => <OpenAnotherButton onPress={close} /> }}
    />
  );

  if (locked) {
    return (
      <Screen>
        {header}
        <PasswordPrompt
          fileName={file.name}
          wrongPassword={locked.wrongPassword}
          busy={unlocking}
          onSubmit={(pw) => void unlock(pw)}
        />
      </Screen>
    );
  }

  return (
    <ReaderFrame
      immersive={immersive}
      background={t.surface}
      toolbar={
        <>
          <IconButton
            icon="magnify-minus-outline"
            label="Zoom out"
            disabled={zoomStep === 0}
            onPress={() => setZoomStep((z) => z - 1)}
          />
          <IconButton
            icon="magnify-plus-outline"
            label="Zoom in"
            disabled={zoomStep === ZOOMS.length - 1}
            onPress={() => setZoomStep((z) => z + 1)}
          />
          <View style={styles.flex} />
          {pdf && (
            <PageJump
              page={page}
              count={pdf.pages.length}
              onJump={(p) => setJump((j) => ({ page: p, seq: j.seq + 1 }))}
            />
          )}
          <FullScreenButton immersive={immersive} />
        </>
      }
    >
      {header}
      <View
        style={styles.flex}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setViewport({ width, height });
        }}
      >
        {pdf && viewport ? (
          <PdfPages
            pdf={pdf}
            width={viewport.width}
            height={viewport.height}
            zoom={ZOOMS[zoomStep]}
            initialPage={file.position?.page ?? 0}
            jump={jump}
            onPageChange={onPageChange}
          />
        ) : (
          <ActivityIndicator style={styles.loading} />
        )}
      </View>
    </ReaderFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { marginTop: 48 },
});

import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';

import {
  baseName,
  deleteFile,
  parseSharedFiles,
  pickPdfs,
  toPickedFiles,
  writeOutput,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import {
  errorMessage,
  LARGE_PDF_BYTES,
  loadPdf,
  PdfPasswordError,
  writeUnlockedCopy,
  type PasswordRequest,
} from '@/core/pdf';
import {
  Button,
  Card,
  OutputCard,
  PasswordPrompt,
  ProgressBar,
  radius,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { formatBytes } from '@/core/utils/format';

import {
  extractPdfText,
  OCR_SUPPORTED,
  wordCount,
  type ExtractMode,
  type ExtractProgress,
  type ExtractResult,
  type OcrScript,
} from '../lib/extract';
import { manifest } from '../manifest';

const MODES = [
  { value: 'auto', label: 'Auto (text + OCR)', hint: 'Text layer + OCR' },
  { value: 'ocr', label: 'OCR all pages', hint: 'Scan every page' },
] as const satisfies readonly { value: ExtractMode; label: string; hint: string }[];

const SCRIPTS = [
  { value: 'latin', label: 'English / Latin', hint: 'Latin script' },
  { value: 'devanagari', label: 'Hindi / Devanagari', hint: 'Hindi + English' },
] as const satisfies readonly { value: OcrScript; label: string; hint: string }[];

type JobState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'cancelled'; result: ExtractResult | null }
  | { status: 'done'; result: ExtractResult }
  | { status: 'error'; message: string };

export function PdfToTextScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialFile] = useState(() => toPickedFiles(parseSharedFiles(shared))[0] ?? null);

  const [file, setFile] = useState<PickedFile | null>(initialFile);
  const [activeUri, setActiveUri] = useState<string | null>(initialFile?.uri ?? null);
  const [mode, setMode] = useState<ExtractMode>('auto');
  const [script, setScript] = useState<OcrScript>('latin');
  const [job, setJob] = useState<JobState>(() =>
    initialFile ? { status: 'running' } : { status: 'idle' },
  );
  const [progress, setProgress] = useState<ExtractProgress | null>(null);
  const [passwordRequest, setPasswordRequest] = useState<PasswordRequest | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [text, setText] = useState('');
  const [saved, setSaved] = useState<OutputFile | null>(null);

  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const unlockedUriRef = useRef<string | null>(null);

  const applyExtractResult = useCallback((result: ExtractResult) => {
    setProgress(null);
    if (result.cancelled) {
      setText(result.text);
      setJob({ status: 'cancelled', result: result.text.length > 0 ? result : null });
      return;
    }
    setText(result.text);
    setJob({ status: 'done', result });
  }, []);

  const runExtraction = useCallback(
    async (
      targetFile: PickedFile,
      targetUri: string,
      nextMode: ExtractMode,
      nextScript: OcrScript,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const id = ++runIdRef.current;

      setJob({ status: 'running' });
      setProgress(null);
      setSaved(null);
      setPasswordRequest(null);

      try {
        const doc = await loadPdf(targetUri);
        if (controller.signal.aborted || id !== runIdRef.current) return;

        const result = await extractPdfText(targetUri, {
          mode: nextMode,
          script: nextScript,
          doc,
          signal: controller.signal,
          onProgress: (p) => {
            if (!controller.signal.aborted && id === runIdRef.current) setProgress(p);
          },
        });
        if (id !== runIdRef.current) return;
        applyExtractResult(result);
      } catch (e) {
        if (id !== runIdRef.current) return;
        setProgress(null);
        if (e instanceof PdfPasswordError) {
          setPasswordRequest({ file: targetFile, wrongPassword: e.wrongPassword });
          setJob({ status: 'idle' });
        } else if (controller.signal.aborted) {
          setJob({ status: 'cancelled', result: null });
        } else {
          setJob({ status: 'error', message: errorMessage(e) });
        }
      }
    },
    [applyExtractResult],
  );

  // Extract a PDF shared into the app straight away.
  useEffect(() => {
    if (!initialFile) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const id = ++runIdRef.current;

    void (async () => {
      try {
        const doc = await loadPdf(initialFile.uri);
        if (controller.signal.aborted || id !== runIdRef.current) return;
        const result = await extractPdfText(initialFile.uri, {
          mode: 'auto',
          script: 'latin',
          doc,
          signal: controller.signal,
          onProgress: (p) => {
            if (!controller.signal.aborted && id === runIdRef.current) setProgress(p);
          },
        });
        if (id !== runIdRef.current) return;
        applyExtractResult(result);
      } catch (e) {
        if (id !== runIdRef.current) return;
        setProgress(null);
        if (e instanceof PdfPasswordError) {
          setPasswordRequest({ file: initialFile, wrongPassword: e.wrongPassword });
          setJob({ status: 'idle' });
        } else if (!controller.signal.aborted) {
          setJob({ status: 'error', message: errorMessage(e) });
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [initialFile, applyExtractResult]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (unlockedUriRef.current) {
        deleteFile(unlockedUriRef.current);
        unlockedUriRef.current = null;
      }
    };
  }, []);

  const choose = async () => {
    try {
      const [picked] = await pickPdfs({ multiple: false });
      if (!picked) return;

      if (unlockedUriRef.current) {
        deleteFile(unlockedUriRef.current);
        unlockedUriRef.current = null;
      }
      setFile(picked);
      setActiveUri(picked.uri);
      setText('');
      setSaved(null);
      void runExtraction(picked, picked.uri, mode, script);
    } catch (e) {
      Alert.alert('Could not open PDF', errorMessage(e));
    }
  };

  const unlock = async (password: string) => {
    const req = passwordRequest;
    if (!req) return;
    setUnlocking(true);
    try {
      const copy = await writeUnlockedCopy(req.file.uri, req.file.name, password);
      if (unlockedUriRef.current) deleteFile(unlockedUriRef.current);
      unlockedUriRef.current = copy.uri;
      setActiveUri(copy.uri);
      setPasswordRequest(null);
      setUnlocking(false);
      void runExtraction(req.file, copy.uri, mode, script);
    } catch (e) {
      setUnlocking(false);
      if (e instanceof PdfPasswordError) {
        setPasswordRequest({ file: req.file, wrongPassword: e.wrongPassword });
      } else {
        setPasswordRequest(null);
        setJob({ status: 'error', message: errorMessage(e) });
      }
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
  };

  const changeMode = (next: ExtractMode) => {
    setMode(next);
    if (file && activeUri && !passwordRequest) {
      void runExtraction(file, activeUri, next, script);
    }
  };

  const changeScript = (next: OcrScript) => {
    setScript(next);
    if (file && activeUri && !passwordRequest) {
      void runExtraction(file, activeUri, mode, next);
    }
  };

  const copyAll = async () => {
    await Clipboard.setStringAsync(text);
    Alert.alert('Copied', 'All text copied to your clipboard.');
  };

  const saveTxt = async () => {
    try {
      const name = `${file ? baseName(file.name) : 'document'}-text.txt`;
      setSaved(await writeOutput(name, new TextEncoder().encode(text)));
    } catch (e) {
      Alert.alert('Could not save', errorMessage(e));
    }
  };

  const busy = job.status === 'running';
  const result =
    job.status === 'done' ? job.result : job.status === 'cancelled' ? job.result : null;
  const fraction = progress ? progress.page / Math.max(1, progress.totalPages) : 0;
  const words = wordCount(text);

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Extract selectable text straight from PDFs, or fall back to on-device OCR for scanned pages.
      </Text>

      <Button
        label={file ? 'Choose another PDF' : 'Choose PDF'}
        icon="file-pdf-box"
        variant={file ? 'secondary' : 'primary'}
        onPress={choose}
        disabled={busy || unlocking}
      />

      {file && (
        <Card>
          <Text variant="heading" numberOfLines={1}>
            {file.name}
          </Text>
          <Text muted>{formatBytes(file.size)}</Text>
          {file.size > LARGE_PDF_BYTES && (
            <Text variant="caption" style={{ color: t.danger }}>
              Large file — reading many pages may be slow.
            </Text>
          )}
        </Card>
      )}

      <Text variant="heading">Extraction mode</Text>
      <Segmented options={MODES} value={mode} onChange={changeMode} disabled={busy || unlocking} />

      <Text variant="heading">OCR script</Text>
      <Segmented
        options={SCRIPTS}
        value={script}
        onChange={changeScript}
        disabled={busy || unlocking || !OCR_SUPPORTED}
      />
      {!OCR_SUPPORTED && (
        <Text variant="caption" muted>
          OCR fallback for scanned PDFs is only available on Android. Selectable PDF text layers
          still work here.
        </Text>
      )}

      {passwordRequest && (
        <PasswordPrompt
          fileName={passwordRequest.file.name}
          wrongPassword={passwordRequest.wrongPassword}
          busy={unlocking}
          onSubmit={(password) => void unlock(password)}
        />
      )}

      {busy && (
        <Card>
          <View style={styles.progressHeader}>
            <Text>
              {progress
                ? `${progress.phase === 'ocr' ? 'Running OCR on' : 'Reading'} page ${progress.page} of ${progress.totalPages}…`
                : 'Opening PDF…'}
            </Text>
            {progress && <Text muted>{Math.round(fraction * 100)}%</Text>}
          </View>
          <ProgressBar progress={fraction} />
          <Button label="Cancel" icon="close" variant="secondary" onPress={cancel} />
        </Card>
      )}

      {job.status === 'cancelled' && (
        <Card>
          <Text muted>
            {result
              ? `Cancelled — showing partial text from ${result.textPages + result.ocrPages} of ${result.pageCount} pages.`
              : 'Extraction cancelled.'}
          </Text>
          {file && activeUri && !passwordRequest && (
            <Button
              label="Extract again"
              icon="refresh"
              variant="secondary"
              onPress={() => void runExtraction(file, activeUri, mode, script)}
            />
          )}
        </Card>
      )}

      {job.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{job.message}</Text>
        </Card>
      )}

      {job.status === 'done' && text.length === 0 && (
        <Card>
          <Text>No text found in this PDF.</Text>
          <Text variant="caption" muted>
            {result && result.ocrUnavailablePages > 0
              ? 'This looks like a scanned PDF. OCR fallback is only available on Android for now.'
              : mode === 'auto' && OCR_SUPPORTED
                ? 'Try switching mode to "OCR all pages", or try Hindi / Devanagari for non-Latin scripts.'
                : 'The pages appear blank or the text could not be recognized.'}
          </Text>
        </Card>
      )}

      {result && text.length > 0 && (
        <>
          <Card>
            <Text variant="caption" muted>
              {`${result.pageCount} page${result.pageCount === 1 ? '' : 's'} · ${words} word${words === 1 ? '' : 's'} · ${text.length} characters`}
              {result.ocrPages > 0
                ? ` · ${result.ocrPages} OCR page${result.ocrPages === 1 ? '' : 's'}`
                : ''}
            </Text>
            <TextInput
              value={text}
              onChangeText={(v) => {
                setText(v);
                setSaved(null);
              }}
              multiline
              scrollEnabled
              editable={!busy}
              textAlignVertical="top"
              accessibilityLabel="Extracted PDF text"
              style={[
                styles.textBox,
                { color: t.text, borderColor: t.border, backgroundColor: t.bg },
              ]}
            />
          </Card>

          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label="Copy all" icon="content-copy" onPress={copyAll} disabled={!text} />
            </View>
            <View style={styles.flex}>
              <Button
                label="Save as .txt"
                icon="file-document-outline"
                variant="secondary"
                onPress={saveTxt}
                disabled={!text}
              />
            </View>
          </View>

          {saved && <OutputCard title="Text file ready" files={[saved]} mimeType="text/plain" />}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  textBox: {
    minHeight: 200,
    maxHeight: 420,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
    fontSize: 15,
    lineHeight: 22,
  },
});

import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Share, StyleSheet, TextInput, View } from 'react-native';

import {
  baseName,
  parseSharedFiles,
  pickImage,
  takePhoto,
  toPickedImages,
  writeOutput,
  type OutputFile,
  type PickedImage,
} from '@/core/media';
import {
  Button,
  Card,
  OutputCard,
  radius,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';

import { OCR_SUPPORTED, recognizeText, type OcrResult, type OcrScript } from '../lib/engine';
import { asParagraphs, wordCount } from '../lib/text';
import { manifest } from '../manifest';

const SCRIPTS = [
  { value: 'latin', label: 'English', hint: 'Latin script' },
  { value: 'devanagari', label: 'Hindi + English', hint: 'Devanagari' },
] as const;

const LAYOUTS = [
  { value: 'lines', label: 'As in image' },
  { value: 'paragraphs', label: 'Paragraphs' },
] as const;

type Layout = (typeof LAYOUTS)[number]['value'];

type Job =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'done'; result: OcrResult }
  | { status: 'error'; message: string };

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function ImageToTextScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialImage] = useState(() => toPickedImages(parseSharedFiles(shared))[0] ?? null);
  const [image, setImage] = useState<PickedImage | null>(initialImage);
  const [script, setScript] = useState<OcrScript>('latin');
  const [layout, setLayout] = useState<Layout>('lines');
  const [job, setJob] = useState<Job>(() =>
    initialImage && OCR_SUPPORTED ? { status: 'running' } : { status: 'idle' },
  );
  const [text, setText] = useState('');
  const [saved, setSaved] = useState<OutputFile | null>(null);
  const runId = useRef(0);

  const recognize = async (img: PickedImage, nextScript: OcrScript, nextLayout: Layout) => {
    const id = ++runId.current;
    setJob({ status: 'running' });
    setSaved(null);
    try {
      const result = await recognizeText(img.uri, nextScript);
      if (id !== runId.current) return;
      setJob({ status: 'done', result });
      setText(nextLayout === 'paragraphs' ? asParagraphs(result.blocks) : result.text);
    } catch (e) {
      if (id === runId.current) setJob({ status: 'error', message: errorText(e) });
    }
  };

  // An image shared into the app is read straight away (job starts as 'running').
  useEffect(() => {
    if (!initialImage || !OCR_SUPPORTED) return;
    const id = ++runId.current;
    recognizeText(initialImage.uri, 'latin').then(
      (result) => {
        if (id !== runId.current) return;
        setJob({ status: 'done', result });
        setText(result.text);
      },
      (e: unknown) => {
        if (id === runId.current) setJob({ status: 'error', message: errorText(e) });
      },
    );
  }, [initialImage]);

  const choose = async (pick: () => Promise<PickedImage | null>) => {
    try {
      const picked = await pick();
      if (!picked) return;
      setImage(picked);
      setText('');
      void recognize(picked, script, layout);
    } catch (e) {
      Alert.alert('Could not get the image', errorText(e));
    }
  };

  const changeScript = (next: OcrScript) => {
    setScript(next);
    if (image) void recognize(image, next, layout);
  };

  const changeLayout = (next: Layout) => {
    setLayout(next);
    setSaved(null);
    if (job.status === 'done') {
      setText(next === 'paragraphs' ? asParagraphs(job.result.blocks) : job.result.text);
    }
  };

  const copy = async () => {
    await Clipboard.setStringAsync(text);
    Alert.alert('Copied', 'The text is on your clipboard.');
  };

  const saveTxt = async () => {
    try {
      const name = `${image ? baseName(image.name) : 'image'}-text.txt`;
      setSaved(await writeOutput(name, new TextEncoder().encode(text)));
    } catch (e) {
      Alert.alert('Could not save', errorText(e));
    }
  };

  const busy = job.status === 'running';
  const result = job.status === 'done' ? job.result : null;
  const aspect = image && image.width > 0 && image.height > 0 ? image.width / image.height : 4 / 3;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Pull text out of photos, screenshots and documents. Recognition runs on your phone — nothing
        is uploaded.
      </Text>

      {!OCR_SUPPORTED && (
        <Card>
          <Text style={{ color: t.danger }}>
            Image to text is only available on Android for now.
          </Text>
        </Card>
      )}

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={image ? 'Another image' : 'Choose image'}
            icon="image-outline"
            variant={image ? 'secondary' : 'primary'}
            onPress={() => choose(pickImage)}
            disabled={busy || !OCR_SUPPORTED}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label="Take photo"
            icon="camera-outline"
            variant="secondary"
            onPress={() => choose(takePhoto)}
            disabled={busy || !OCR_SUPPORTED}
          />
        </View>
      </View>

      <Text variant="heading">Language</Text>
      <Segmented options={SCRIPTS} value={script} onChange={changeScript} disabled={busy} />

      {image && (
        <Image
          source={{ uri: image.uri }}
          resizeMode="contain"
          accessibilityLabel="Selected image"
          style={[
            styles.preview,
            { aspectRatio: Math.max(0.5, Math.min(aspect, 2)), backgroundColor: t.surface },
          ]}
        />
      )}

      {busy && (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text muted>Reading text…</Text>
        </View>
      )}

      {job.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{job.message}</Text>
        </Card>
      )}

      {result && result.blocks.length === 0 && (
        <Card>
          <Text>No text found.</Text>
          <Text variant="caption" muted>
            Try a sharper, well-lit photo
            {script === 'latin' ? ', or switch to Hindi + English for Devanagari text' : ''}.
          </Text>
        </Card>
      )}

      {result && result.blocks.length > 0 && (
        <>
          <Segmented options={LAYOUTS} value={layout} onChange={changeLayout} />

          <Card>
            <Text variant="caption" muted>
              {wordCount(text)} words · {text.length} characters · edit before copying if needed
            </Text>
            <TextInput
              value={text}
              onChangeText={(v) => {
                setText(v);
                setSaved(null);
              }}
              multiline
              scrollEnabled
              textAlignVertical="top"
              accessibilityLabel="Recognized text"
              style={[
                styles.textBox,
                { color: t.text, borderColor: t.border, backgroundColor: t.bg },
              ]}
            />
          </Card>

          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label="Copy" icon="content-copy" onPress={copy} disabled={!text} />
            </View>
            <View style={styles.flex}>
              <Button
                label="Share"
                icon="share-variant-outline"
                variant="secondary"
                onPress={() => void Share.share({ message: text })}
                disabled={!text}
              />
            </View>
          </View>
          <Button
            label="Save as .txt"
            icon="file-document-outline"
            variant="secondary"
            onPress={saveTxt}
            disabled={!text}
          />

          {saved && <OutputCard title="Text file ready" files={[saved]} mimeType="text/plain" />}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  center: { alignItems: 'center', padding: spacing.md, gap: spacing.sm },
  preview: { width: '100%', borderRadius: radius.md, maxHeight: 360 },
  textBox: {
    minHeight: 180,
    maxHeight: 420,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
    fontSize: 15,
    lineHeight: 22,
  },
});

import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, TextInput } from 'react-native';
import type { FontSize, PageSize } from '@everything/pdf/text-to-pdf';

import { baseName } from '@/core/media';
import { errorMessage, PDF_MIME } from '@/core/pdf';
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
import { useTask } from '@/core/utils/useTask';

import { textToPdf, type TextPdfResult } from '../lib/build';
import { pickTextFile } from '../lib/importText';
import { manifest } from '../manifest';

const PAGE_SIZES = [
  { value: 'a4', label: 'A4' },
  { value: 'letter', label: 'Letter' },
] as const satisfies readonly { value: PageSize; label: string }[];

const FONT_SIZES = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
] as const satisfies readonly { value: FontSize; label: string }[];

export function TextToPdfScreen() {
  const t = useTheme();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [fontSize, setFontSize] = useState<FontSize>('medium');
  const task = useTask<TextPdfResult>();
  const busy = task.state.status === 'running';

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  const importFile = async () => {
    try {
      const picked = await pickTextFile();
      if (!picked) return;
      change(setText)(picked.text);
      if (!title.trim()) setTitle(baseName(picked.name));
    } catch (e) {
      Alert.alert('Could not open file', errorMessage(e));
    }
  };

  const create = () => task.run(() => textToPdf(text, { title, pageSize, fontSize }));

  const inputStyle = [
    styles.input,
    { color: t.text, borderColor: t.border, backgroundColor: t.bg },
  ];

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>Type or paste text, or import a .txt file.</Text>

      <TextInput
        value={title}
        onChangeText={change(setTitle)}
        editable={!busy}
        placeholder="Title (optional)"
        placeholderTextColor={t.muted}
        returnKeyType="next"
        style={inputStyle}
      />

      <TextInput
        value={text}
        onChangeText={change(setText)}
        editable={!busy}
        placeholder="Start typing…"
        placeholderTextColor={t.muted}
        multiline
        textAlignVertical="top"
        style={[inputStyle, styles.body]}
      />

      <Button
        label={text ? 'Replace with a .txt file' : 'Import .txt file'}
        icon="file-upload-outline"
        variant="secondary"
        onPress={importFile}
        disabled={busy}
      />

      <Text variant="heading">Page size</Text>
      <Segmented
        options={PAGE_SIZES}
        value={pageSize}
        onChange={change(setPageSize)}
        disabled={busy}
      />

      <Text variant="heading">Text size</Text>
      <Segmented
        options={FONT_SIZES}
        value={fontSize}
        onChange={change(setFontSize)}
        disabled={busy}
      />

      <Button
        label="Create PDF"
        onPress={create}
        loading={busy}
        disabled={!text.trim() && !title.trim()}
      />

      {task.state.status === 'done' && (
        <>
          <OutputCard
            title="PDF created"
            subtitle={`${task.state.result.pages} page${task.state.result.pages === 1 ? '' : 's'}`}
            files={[task.state.result.file]}
            mimeType={PDF_MIME}
          />
          {task.state.result.replaced > 0 && (
            <Text variant="caption" muted>
              {`${task.state.result.replaced} character${task.state.result.replaced === 1 ? ' was' : 's were'} replaced with "?" — emoji and non-Latin text aren't supported by the PDF font.`}
            </Text>
          )}
        </>
      )}

      {task.state.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{task.state.message}</Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    fontSize: 15,
  },
  body: { minHeight: 200, maxHeight: 420 },
});

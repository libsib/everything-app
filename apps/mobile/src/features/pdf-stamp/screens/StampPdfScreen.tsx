import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import {
  MODE_OPTIONS,
  NUMBER_FORMAT_OPTIONS,
  NUMBER_POSITION_OPTIONS,
  STRENGTH_OPTIONS,
  WATERMARK_MAX_LENGTH,
  WATERMARK_POSITION_OPTIONS,
  type NumberFormat,
  type NumberPosition,
  type StampMode,
  type WatermarkPosition,
  type WatermarkStrength,
} from '@everything/pdf/stamp';

import {
  parseSharedFiles,
  pickPdfs,
  toPickedFiles,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import { LARGE_PDF_BYTES, PDF_MIME } from '@/core/pdf';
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
import { formatBytes } from '@everything/shared';
import { useTask } from '@/core/utils/useTask';

import { numberPdf, watermarkPdf } from '../lib/stamp';
import { manifest } from '../manifest';

export function StampPdfScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [file, setFile] = useState<PickedFile | null>(
    () => toPickedFiles(parseSharedFiles(shared))[0] ?? null,
  );
  const [mode, setMode] = useState<StampMode>('watermark');
  const [text, setText] = useState('CONFIDENTIAL');
  const [strength, setStrength] = useState<WatermarkStrength>('medium');
  const [wmPosition, setWmPosition] = useState<WatermarkPosition>('diagonal');
  const [format, setFormat] = useState<NumberFormat>('plain');
  const [numPosition, setNumPosition] = useState<NumberPosition>('bottom-center');

  const task = useTask<OutputFile>();
  const busy = task.state.status === 'running';

  /** Wraps a setter so any option change clears a stale result. */
  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  const choose = async () => {
    const [picked] = await pickPdfs({ multiple: false });
    if (!picked) return;
    setFile(picked);
    task.reset();
  };

  const run = () => {
    if (!file) return;
    task.run(() =>
      mode === 'watermark'
        ? watermarkPdf(file, { text, strength, position: wmPosition })
        : numberPdf(file, { format, position: numPosition }),
    );
  };

  const canRun = mode === 'numbers' || text.trim().length > 0;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Button
        label={file ? 'Choose another PDF' : 'Choose PDF'}
        variant={file ? 'secondary' : 'primary'}
        onPress={choose}
        disabled={busy}
      />

      {file && (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {file.name}
            </Text>
            <Text muted>{formatBytes(file.size)}</Text>
            {file.size > LARGE_PDF_BYTES && (
              <Text variant="caption" style={{ color: t.danger }}>
                Large file — saving may be slow on some phones.
              </Text>
            )}
          </Card>

          <Segmented
            options={MODE_OPTIONS}
            value={mode}
            onChange={change(setMode)}
            disabled={busy}
          />

          {mode === 'watermark' ? (
            <>
              <Text variant="heading">Text</Text>
              <View style={[styles.inputRow, { borderColor: t.border, backgroundColor: t.card }]}>
                <TextInput
                  value={text}
                  onChangeText={change(setText)}
                  editable={!busy}
                  placeholder="CONFIDENTIAL"
                  placeholderTextColor={t.muted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={WATERMARK_MAX_LENGTH}
                  returnKeyType="done"
                  style={[styles.input, { color: t.text }]}
                />
              </View>

              <Text variant="heading">Strength</Text>
              <Segmented
                options={STRENGTH_OPTIONS}
                value={strength}
                onChange={change(setStrength)}
                disabled={busy}
              />

              <Text variant="heading">Position</Text>
              <Segmented
                options={WATERMARK_POSITION_OPTIONS}
                value={wmPosition}
                onChange={change(setWmPosition)}
                disabled={busy}
              />
            </>
          ) : (
            <>
              <Text variant="heading">Format</Text>
              <Segmented
                options={NUMBER_FORMAT_OPTIONS}
                value={format}
                onChange={change(setFormat)}
                disabled={busy}
              />

              <Text variant="heading">Position</Text>
              <Segmented
                options={NUMBER_POSITION_OPTIONS}
                value={numPosition}
                onChange={change(setNumPosition)}
                disabled={busy}
              />
            </>
          )}

          <Button
            label={mode === 'watermark' ? 'Add watermark' : 'Add page numbers'}
            onPress={run}
            loading={busy}
            disabled={!canRun}
          />
        </>
      )}

      {task.state.status === 'done' && (
        <OutputCard
          title={mode === 'watermark' ? 'Watermark added' : 'Page numbers added'}
          files={[task.state.result]}
          mimeType={PDF_MIME}
        />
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
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    minHeight: 46,
  },
  input: { flex: 1, fontSize: 15, paddingVertical: spacing.xs },
});

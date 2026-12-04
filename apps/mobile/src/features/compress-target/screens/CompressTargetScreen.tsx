import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import {
  deleteFile,
  fileSize,
  parseSharedFiles,
  pickAnyFile,
  pickPhotoOrVideo,
  saveImageToGallery,
  saveVideoToGallery,
  type PickedAnyFile,
} from '@/core/media';
import { LARGE_PDF_BYTES } from '@/core/pdf';
import {
  Button,
  Card,
  cardShadow,
  categoryTone,
  Icon,
  type IconName,
  OutputCard,
  ProgressBar,
  radius,
  Screen,
  Segmented,
  spacing,
  Text,
  TextField,
  useTheme,
} from '@/core/ui';
import {
  detectTargetKind,
  KIND_LABEL,
  parseTargetBytes,
  SizeUnit,
  TARGET_PRESETS,
  type TargetKind,
  UNIT_OPTIONS,
} from '@everything/media/compress-target';
import { formatBytes, percentSaved } from '@everything/shared';

import {
  CancelledError,
  compressToTarget,
  type TargetCompressInput,
  type TargetCompressJob,
  type TargetCompressResult,
} from '../lib/engine';
import { manifest } from '../manifest';

const KEEP_AWAKE_TAG = 'compress-target';

const KIND_ICON: Record<TargetKind, IconName> = {
  video: 'video-outline',
  pdf: 'file-document-outline',
  image: 'image-outline',
};

type JobState =
  | { status: 'idle' }
  | { status: 'running'; progress: number }
  | { status: 'done'; result: TargetCompressResult }
  | { status: 'error'; message: string };

type InitialSelection = {
  file: TargetCompressInput | null;
  unsupported: PickedAnyFile | null;
};

function resolveSelection(raw: PickedAnyFile | undefined): InitialSelection {
  if (!raw) return { file: null, unsupported: null };
  const resolvedSize = raw.size > 0 ? raw.size : fileSize(raw.uri);
  const normalized: PickedAnyFile = { ...raw, size: resolvedSize };
  const kind = detectTargetKind(normalized.name, normalized.mimeType);
  if (!kind) return { file: null, unsupported: normalized };
  return {
    file: { uri: normalized.uri, name: normalized.name, size: normalized.size, kind },
    unsupported: null,
  };
}

export function CompressTargetScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initial] = useState<InitialSelection>(() => resolveSelection(parseSharedFiles(shared)[0]));

  const [file, setFile] = useState<TargetCompressInput | null>(initial.file);
  const [unsupported, setUnsupported] = useState<PickedAnyFile | null>(initial.unsupported);
  const [picking, setPicking] = useState(false);

  const [rawValue, setRawValue] = useState('2');
  const [unit, setUnit] = useState<SizeUnit>('MB');
  const [jobState, setJobState] = useState<JobState>({ status: 'idle' });
  const [savedGallery, setSavedGallery] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);

  const jobRef = useRef<TargetCompressJob | null>(null);
  const outputUriRef = useRef<string | null>(null);

  const discardOutput = () => {
    if (outputUriRef.current) {
      deleteFile(outputUriRef.current);
      outputUriRef.current = null;
    }
  };

  useEffect(
    () => () => {
      jobRef.current?.cancel();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      if (outputUriRef.current) {
        deleteFile(outputUriRef.current);
        outputUriRef.current = null;
      }
    },
    [],
  );

  const busy = jobState.status === 'running';
  const targetBytes = parseTargetBytes(rawValue, unit);
  const alreadyUnderTarget = Boolean(
    file && targetBytes !== null && file.size > 0 && file.size <= targetBytes,
  );
  const hasInvalidCustom = rawValue.trim().length > 0 && targetBytes === null;

  const resetOutcome = () => {
    discardOutput();
    setSavedGallery(false);
    setJobState({ status: 'idle' });
  };

  const choose = async (pick: () => Promise<PickedAnyFile | null>) => {
    if (picking || busy) return;
    setPicking(true);
    try {
      const picked = await pick();
      if (!picked) return;
      const next = resolveSelection(picked);
      resetOutcome();
      setFile(next.file);
      setUnsupported(next.unsupported);
    } finally {
      setPicking(false);
    }
  };

  const start = async () => {
    if (!file || targetBytes === null || alreadyUnderTarget || busy) return;
    resetOutcome();
    setJobState({ status: 'running', progress: 0 });
    await activateKeepAwakeAsync(KEEP_AWAKE_TAG);

    const job = compressToTarget(file, targetBytes, (progress) => {
      if (jobRef.current !== job) return;
      setJobState({ status: 'running', progress });
    });
    jobRef.current = job;

    try {
      const result = await job.result;
      if (jobRef.current !== job) {
        if (result.output) deleteFile(result.output.uri);
        return;
      }
      if (result.output) outputUriRef.current = result.output.uri;
      setJobState({ status: 'done', result });
    } catch (e) {
      if (jobRef.current !== job || e instanceof CancelledError) return;
      setJobState({
        status: 'error',
        message: e instanceof Error && e.message ? e.message : 'Compression failed.',
      });
    } finally {
      if (jobRef.current === job) jobRef.current = null;
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    }
  };

  const cancel = () => {
    if (!busy) return;
    const active = jobRef.current;
    jobRef.current = null;
    active?.cancel();
    deactivateKeepAwake(KEEP_AWAKE_TAG);
    setJobState({ status: 'idle' });
  };

  const onSaveGallery = async (uri: string, kind: TargetKind) => {
    if (savingGallery) return;
    setSavingGallery(true);
    try {
      const ok = kind === 'video' ? await saveVideoToGallery(uri) : await saveImageToGallery(uri);
      if (ok) setSavedGallery(true);
      else Alert.alert('Permission needed', 'Allow access to save media to your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  const result = jobState.status === 'done' ? jobState.result : null;
  const savedPct =
    result && result.beforeBytes > 0 ? percentSaved(result.beforeBytes, result.afterBytes) : 0;
  const kindTone = file ? categoryTone(t, file.kind) : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Pick a video, PDF, or photo and set a target file size. Everything stays on your phone.
      </Text>

      <View style={file ? styles.pickerRow : styles.pickerCol}>
        <View style={file ? styles.flex1 : undefined}>
          <Button
            label={file ? 'Other file' : 'Choose a file'}
            icon="folder-open-outline"
            variant={file ? 'secondary' : 'primary'}
            onPress={() => choose(pickAnyFile)}
            loading={picking && !file}
            disabled={busy || picking}
          />
        </View>
        <View style={file ? styles.flex1 : undefined}>
          <Button
            label={file ? 'Gallery' : 'Choose from gallery'}
            icon="image-multiple-outline"
            variant="secondary"
            onPress={() => choose(pickPhotoOrVideo)}
            disabled={busy || picking}
          />
        </View>
      </View>

      {unsupported && (
        <Card>
          <Text variant="heading" numberOfLines={1}>
            {unsupported.name}
          </Text>
          <Text style={{ color: t.danger }}>
            Unsupported file type
            {unsupported.size > 0 ? ` (${formatBytes(unsupported.size)})` : ''}. Choose a video,
            PDF, or image.
          </Text>
        </Card>
      )}

      {file && kindTone && (
        <>
          <Card>
            <View style={styles.fileRow}>
              <View style={[styles.kindBadge, { backgroundColor: kindTone.bg }]}>
                <Icon name={KIND_ICON[file.kind]} size={22} color={kindTone.fg} />
              </View>
              <View style={styles.fileMeta}>
                <Text variant="heading" numberOfLines={1}>
                  {file.name}
                </Text>
                <Text muted>
                  {KIND_LABEL[file.kind]}
                  {file.size > 0 ? ` · ${formatBytes(file.size)}` : ''}
                </Text>
              </View>
            </View>
            {file.kind === 'pdf' && file.size > LARGE_PDF_BYTES && (
              <Text variant="caption" style={{ color: t.danger }}>
                Large PDF — compression may be slow or run out of memory on some phones.
              </Text>
            )}
          </Card>

          <Text variant="heading">Target size</Text>

          <View style={[styles.chips, { backgroundColor: t.surface, borderColor: t.border }]}>
            {TARGET_PRESETS.map((preset) => {
              const selected = targetBytes === preset.bytes;
              return (
                <Pressable
                  key={preset.label}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: busy }}
                  disabled={busy}
                  onPress={() => {
                    setRawValue(preset.value);
                    setUnit(preset.unit);
                    resetOutcome();
                  }}
                  style={[
                    styles.chip,
                    selected ? [{ backgroundColor: t.card }, cardShadow(t)] : null,
                    { opacity: busy ? 0.45 : 1 },
                  ]}
                >
                  <Text
                    style={{
                      fontWeight: selected ? '700' : '500',
                      color: selected ? t.accent : t.text,
                    }}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.customRow}>
            <View style={styles.flex1}>
              <TextField
                value={rawValue}
                onChangeText={(text) => {
                  setRawValue(text);
                  resetOutcome();
                }}
                keyboardType="decimal-pad"
                placeholder="Custom size"
                editable={!busy}
                invalid={hasInvalidCustom}
                accessibilityLabel="Target size value"
              />
            </View>
            <View style={styles.unitToggle}>
              <Segmented
                options={UNIT_OPTIONS}
                value={unit}
                onChange={(nextUnit) => {
                  setUnit(nextUnit);
                  resetOutcome();
                }}
                disabled={busy}
              />
            </View>
          </View>

          {hasInvalidCustom && (
            <Text variant="caption" style={{ color: t.danger }}>
              Enter a number greater than 0.
            </Text>
          )}

          {alreadyUnderTarget && targetBytes !== null && (
            <Card>
              <View style={styles.guardRow}>
                <Icon name="check-circle-outline" size={20} color={t.success} />
                <Text style={styles.flex1}>
                  Already under {formatBytes(targetBytes)} ({formatBytes(file.size)}) — no
                  compression needed.
                </Text>
              </View>
            </Card>
          )}

          {busy ? (
            <Card>
              <Text>
                Compressing {KIND_LABEL[file.kind].toLowerCase()}…{' '}
                {Math.round(jobState.progress * 100)}%
              </Text>
              <ProgressBar progress={jobState.progress} />
              {file.kind === 'video' && (
                <>
                  <Text variant="caption" muted>
                    Keep the app open until it finishes.
                  </Text>
                  <Button label="Cancel" variant="danger" onPress={cancel} />
                </>
              )}
            </Card>
          ) : (
            <Button
              label={
                targetBytes !== null
                  ? `Compress under ${formatBytes(targetBytes)}`
                  : 'Compress to size'
              }
              onPress={start}
              disabled={targetBytes === null || alreadyUnderTarget}
            />
          )}
        </>
      )}

      {result?.output && file && (
        <>
          <OutputCard
            title={
              result.hitTarget
                ? savedPct > 0
                  ? `Target hit · ${savedPct}% smaller`
                  : 'Target hit'
                : savedPct > 0
                  ? `Closest fit · ${savedPct}% smaller`
                  : 'Could not reach target'
            }
            subtitle={[
              result.beforeBytes > 0
                ? `${formatBytes(result.beforeBytes)} → ${formatBytes(result.afterBytes)}`
                : formatBytes(result.afterBytes),
              result.hitTarget
                ? `Under ${formatBytes(result.targetBytes)}`
                : `Above ${formatBytes(result.targetBytes)} target`,
            ].join(' · ')}
            files={[result.output]}
            mimeType={result.mimeType}
          />
          {result.note && (
            <Card>
              <Text muted>{result.note}</Text>
            </Card>
          )}
          {(file.kind === 'image' || file.kind === 'video') && (
            <Button
              label={savedGallery ? 'Saved to gallery' : 'Save to gallery'}
              icon={savedGallery ? 'check' : 'download-outline'}
              variant="secondary"
              loading={savingGallery}
              disabled={savedGallery}
              onPress={() => onSaveGallery(result.output!.uri, file.kind)}
            />
          )}
        </>
      )}

      {result && !result.output && (
        <Card>
          <Text variant="heading">Could not reach {formatBytes(result.targetBytes)}</Text>
          <Text muted>
            {result.note ??
              `Could not make this file smaller than ${formatBytes(result.beforeBytes)}.`}
          </Text>
        </Card>
      )}

      {jobState.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{jobState.message}</Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  pickerCol: { gap: spacing.sm },
  pickerRow: { flexDirection: 'row', gap: spacing.sm },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  kindBadge: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileMeta: { flex: 1, gap: 2 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xs,
  },
  chip: {
    flexGrow: 1,
    minWidth: '18%',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  unitToggle: { width: 132 },
  guardRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});

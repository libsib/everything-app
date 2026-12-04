import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';

import {
  parseSharedFiles,
  pickImages,
  saveImageToGallery,
  toPickedImages,
  type PickedImage,
} from '@/core/media';
import {
  Button,
  Card,
  cardShadow,
  IconButton,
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
import { useTask } from '@/core/utils/useTask';
import {
  DIMENSION_PRESETS,
  KB_TARGET_OPTIONS,
  MODE_OPTIONS,
  parseCustomKb,
  type DimensionPresetId,
  type KbTargetOption,
  type PresetMode,
} from '@everything/media/image/presets';
import { formatBytes, percentSaved } from '@everything/shared';

import { resizeImages, type ResizeResult } from '../lib/resize';
import { manifest } from '../manifest';

function buildOutputSummary(result: ResizeResult): { title: string; subtitle: string } {
  const { items, beforeBytes, afterBytes } = result;
  const savedPct = beforeBytes > 0 ? percentSaved(beforeBytes, afterBytes) : 0;
  const sizeComparison =
    beforeBytes > 0
      ? `${formatBytes(beforeBytes)} → ${formatBytes(afterBytes)}${
          savedPct > 0 ? ` (${savedPct}% smaller)` : ''
        }`
      : formatBytes(afterBytes);

  if (items.length === 1) {
    const item = items[0];
    return {
      title: `${item.width}×${item.height} · ${formatBytes(item.file.size)}`,
      subtitle: sizeComparison,
    };
  }

  const first = items[0];
  const allSameDims = items.every((it) => it.width === first.width && it.height === first.height);
  const dimsText = allSameDims
    ? `${first.width}×${first.height}`
    : items.map((it) => `${it.width}×${it.height}`).join(', ');

  return {
    title:
      savedPct > 0
        ? `${savedPct}% smaller (${items.length} images)`
        : `Done (${items.length} images)`,
    subtitle: `${dimsText} · ${sizeComparison}`,
  };
}

export function ImagePresetsScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [images, setImages] = useState<PickedImage[]>(() =>
    toPickedImages(parseSharedFiles(shared)),
  );
  const [mode, setMode] = useState<PresetMode>('dimension');
  const [presetId, setPresetId] = useState<DimensionPresetId>('passport');
  const [kbOption, setKbOption] = useState<KbTargetOption>('50');
  const [customKb, setCustomKb] = useState('');
  const [progress, setProgress] = useState(0);
  const [savedGallery, setSavedGallery] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);

  const task = useTask<ResizeResult>();
  const busy = task.state.status === 'running';

  const parsedCustomKb = parseCustomKb(customKb);
  const targetKb =
    kbOption === 'custom'
      ? parsedCustomKb
      : (KB_TARGET_OPTIONS.find((o) => o.value === kbOption)?.kb ?? null);

  const resetResults = () => {
    task.reset();
    setSavedGallery(false);
  };

  const add = async () => {
    const picked = await pickImages();
    if (!picked.length) return;
    setImages((prev) => [...prev, ...picked]);
    resetResults();
  };

  const run = () => {
    if (!images.length) return;
    if (mode === 'kb' && targetKb === null) return;
    setProgress(0);
    setSavedGallery(false);
    const options =
      mode === 'dimension'
        ? ({ mode: 'dimension', presetId } as const)
        : ({ mode: 'kb', targetKb: targetKb! } as const);
    task.run(() => resizeImages(images, options, setProgress));
  };

  const onSaveAllGallery = async (files: readonly { uri: string }[]) => {
    setSavingGallery(true);
    try {
      for (const f of files) {
        const ok = await saveImageToGallery(f.uri);
        if (!ok) {
          Alert.alert('Permission needed', 'Allow access to save images to your gallery.');
          return;
        }
      }
      setSavedGallery(true);
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  const result = task.state.status === 'done' ? task.state.result : null;
  const summary = result ? buildOutputSummary(result) : null;
  const missedTarget = result ? result.items.some((it) => !it.metTarget) : false;
  const canRun = images.length > 0 && (mode === 'dimension' || targetKb !== null);

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>
        Resize photos for passport, visa, or social profiles, or compress under an exact KB target.
      </Text>

      {images.map((img, i) => (
        <View key={img.id} style={[styles.row, { backgroundColor: t.card, borderColor: t.border }]}>
          <Image source={{ uri: img.uri }} style={[styles.thumb, { borderColor: t.border }]} />
          <View style={styles.meta}>
            <Text numberOfLines={1}>{img.name}</Text>
            <Text variant="caption" muted>
              {[
                img.width && img.height ? `${img.width}×${img.height}` : '',
                img.size > 0 ? formatBytes(img.size) : '',
              ]
                .filter(Boolean)
                .join(' · ') || `Image ${i + 1}`}
            </Text>
          </View>
          <IconButton
            icon="close"
            label="Remove image"
            disabled={busy}
            onPress={() => {
              setImages((prev) => prev.filter((_, idx) => idx !== i));
              resetResults();
            }}
          />
        </View>
      ))}

      <Button
        label={images.length ? 'Add more images' : 'Choose images'}
        variant={images.length ? 'secondary' : 'primary'}
        disabled={busy}
        onPress={add}
      />

      {images.length > 0 && (
        <>
          <Text variant="heading">Mode</Text>
          <Segmented
            options={MODE_OPTIONS}
            value={mode}
            onChange={(next) => {
              setMode(next);
              resetResults();
            }}
            disabled={busy}
          />

          {mode === 'dimension' ? (
            <>
              <Text variant="heading">Dimension preset</Text>
              <View style={[styles.chips, { backgroundColor: t.surface, borderColor: t.border }]}>
                {DIMENSION_PRESETS.map((preset) => {
                  const selected = preset.id === presetId;
                  return (
                    <Pressable
                      key={preset.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected, disabled: busy }}
                      disabled={busy}
                      onPress={() => {
                        setPresetId(preset.id);
                        resetResults();
                      }}
                      style={[
                        styles.chip,
                        selected ? [{ backgroundColor: t.card }, cardShadow(t)] : null,
                        { opacity: busy ? 0.45 : 1 },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          fontWeight: selected ? '700' : '500',
                          color: selected ? t.accent : t.text,
                        }}
                      >
                        {preset.label}
                      </Text>
                      <Text variant="caption" muted numberOfLines={1}>
                        {preset.sizeLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text variant="caption" muted>
                Exact presets center-crop to match the target aspect ratio before resizing.
              </Text>
            </>
          ) : (
            <>
              <Text variant="heading">Target size</Text>
              <View style={[styles.chips, { backgroundColor: t.surface, borderColor: t.border }]}>
                {KB_TARGET_OPTIONS.map((opt) => {
                  const selected = opt.value === kbOption;
                  return (
                    <Pressable
                      key={opt.value}
                      accessibilityRole="radio"
                      accessibilityState={{ selected, disabled: busy }}
                      disabled={busy}
                      onPress={() => {
                        setKbOption(opt.value);
                        resetResults();
                      }}
                      style={[
                        styles.chip,
                        selected ? [{ backgroundColor: t.card }, cardShadow(t)] : null,
                        { opacity: busy ? 0.45 : 1 },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          fontWeight: selected ? '700' : '500',
                          color: selected ? t.accent : t.text,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {kbOption === 'custom' && (
                <View style={styles.customField}>
                  <TextField
                    value={customKb}
                    onChangeText={(text) => {
                      setCustomKb(text);
                      resetResults();
                    }}
                    placeholder="Target size in KB (e.g. 35)"
                    keyboardType="numeric"
                    editable={!busy}
                    invalid={customKb.length > 0 && parsedCustomKb === null}
                  />
                  {customKb.length > 0 && parsedCustomKb === null && (
                    <Text variant="caption" style={{ color: t.danger }}>
                      Enter a number of 1 KB or higher.
                    </Text>
                  )}
                </View>
              )}
            </>
          )}

          <Button
            label={
              mode === 'dimension'
                ? `Apply preset (${images.length} image${images.length === 1 ? '' : 's'})`
                : targetKb !== null
                  ? `Compress under ${targetKb} KB`
                  : 'Enter target KB'
            }
            onPress={run}
            disabled={!canRun}
            loading={busy}
          />
        </>
      )}

      {busy && (
        <Card>
          <Text>Processing… {Math.round(progress * 100)}%</Text>
          <ProgressBar progress={progress} />
        </Card>
      )}

      {result && summary && (
        <>
          <OutputCard
            title={summary.title}
            subtitle={summary.subtitle}
            files={result.files}
            mimeType={result.mimeType}
          />
          {missedTarget && (
            <Text variant="caption" style={{ color: t.danger }}>
              Could not compress below {targetKb} KB even at minimum size; kept the smallest file.
            </Text>
          )}
          <Button
            label={savedGallery ? 'Saved to gallery' : 'Save to gallery'}
            variant="secondary"
            loading={savingGallery}
            disabled={savedGallery}
            onPress={() => onSaveAllGallery(result.files)}
          />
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  thumb: { width: 44, height: 44, borderRadius: radius.sm, borderWidth: 1 },
  meta: { flex: 1, gap: 2 },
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
    minWidth: '45%',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    gap: 2,
  },
  customField: { gap: spacing.xs },
});

import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';

import {
  deleteFile,
  parseSharedFiles,
  pickVideo,
  pickVideoFile,
  saveVideoToGallery,
  toPickedVideo,
  VIDEO_MIME,
  type OutputFile,
  type PickedVideo,
} from '@/core/media';
import {
  Button,
  Card,
  cardShadow,
  OutputCard,
  ProgressBar,
  radius,
  Screen,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import {
  isFastMuteCopy,
  SPEED_PRESETS,
  type SpeedValue,
} from '@everything/media/ffmpeg/video-speed';
import { formatBytes, formatDuration } from '@everything/shared';

import { processVideoSpeed, readVideoInfo, SPEED_SUPPORTED } from '../lib/engine';
import { manifest } from '../manifest';

const KEEP_AWAKE_TAG = 'video-speed';

type Job =
  | { status: 'idle' }
  | { status: 'running'; progress: number }
  | { status: 'done'; file: OutputFile; durationMs: number }
  | { status: 'error'; message: string };

const SPEED_ROWS = [SPEED_PRESETS.slice(0, 3), SPEED_PRESETS.slice(3, 6)] as const;

export function VideoSpeedScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [input, setInput] = useState<PickedVideo | null>(() => {
    const first = parseSharedFiles(shared)[0];
    return first ? toPickedVideo(first) : null;
  });
  const [speed, setSpeed] = useState<SpeedValue>(1);
  const [mute, setMute] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [job, setJob] = useState<Job>({ status: 'idle' });
  const [savedUri, setSavedUri] = useState<string | null>(null);
  const [savingGallery, setSavingGallery] = useState(false);

  const cancelRef = useRef<(() => void) | null>(null);
  const outputUriRef = useRef<string | null>(null);

  const inputUri = input?.uri ?? null;
  const inputDurationMs = input?.durationMs ?? 0;

  // Fill in duration/dimensions for shared videos and file-browser picks.
  useEffect(() => {
    if (!inputUri || inputDurationMs > 0) return;
    let active = true;
    readVideoInfo(inputUri).then((info) => {
      if (!active || !info) return;
      setInput((prev) => (prev && prev.uri === inputUri ? { ...prev, ...info } : prev));
    });
    return () => {
      active = false;
    };
  }, [inputUri, inputDurationMs]);

  // Stop any active FFmpeg run when leaving the screen.
  useEffect(
    () => () => {
      cancelRef.current?.();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      if (outputUriRef.current) {
        deleteFile(outputUriRef.current);
        outputUriRef.current = null;
      }
    },
    [],
  );

  const busy = job.status === 'running';
  const hasChanges = speed !== 1 || mute || reverse;
  const fastCopy = isFastMuteCopy({ speed, mute, reverse });
  const savedToGallery = job.status === 'done' && savedUri === job.file.uri;

  const discardOutput = () => {
    if (outputUriRef.current) {
      deleteFile(outputUriRef.current);
      outputUriRef.current = null;
    }
    setSavedUri(null);
  };

  const resetResult = () => {
    if (!busy) setJob({ status: 'idle' });
  };

  const chooseFromGallery = async () => {
    const picked = await pickVideo();
    if (!picked) return;
    discardOutput();
    setInput(picked);
    setJob({ status: 'idle' });
  };

  const chooseFromFiles = async () => {
    const picked = await pickVideoFile();
    if (!picked) return;
    discardOutput();
    setInput({
      uri: picked.uri,
      name: picked.name,
      size: picked.size,
      durationMs: 0,
      width: 0,
      height: 0,
    });
    setJob({ status: 'idle' });
  };

  const start = async () => {
    if (!input || !hasChanges || busy) return;
    discardOutput();
    setJob({ status: 'running', progress: 0 });
    await activateKeepAwakeAsync(KEEP_AWAKE_TAG);

    const current = processVideoSpeed(
      input.uri,
      input.name,
      input.durationMs,
      { speed, mute, reverse },
      (progress) => setJob((j) => (j.status === 'running' ? { status: 'running', progress } : j)),
    );
    cancelRef.current = current.cancel;

    try {
      const res = await current.result;
      outputUriRef.current = res.file.uri;
      setJob({ status: 'done', file: res.file, durationMs: res.durationMs });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setJob(/cancel/i.test(message) ? { status: 'idle' } : { status: 'error', message });
    } finally {
      cancelRef.current = null;
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    }
  };

  const onSaveGallery = async (uri: string) => {
    setSavingGallery(true);
    try {
      const ok = await saveVideoToGallery(uri);
      if (ok) setSavedUri(uri);
      else Alert.alert('Permission needed', 'Allow access to save videos to your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  const estimatedOutMs = input && input.durationMs > 0 ? Math.round(input.durationMs / speed) : 0;
  const summaryParts: string[] = [];
  if (input && input.durationMs > 0 && estimatedOutMs > 0) {
    summaryParts.push(
      speed === 1
        ? formatDuration(input.durationMs)
        : `${formatDuration(input.durationMs)} → ${formatDuration(estimatedOutMs)}`,
    );
  }
  if (speed !== 1) summaryParts.push(`${speed}× speed`);
  if (reverse) summaryParts.push('Reversed');
  summaryParts.push(mute ? 'Muted' : 'Audio kept');
  if (fastCopy) summaryParts.push('Fast stream copy');

  const doneSubtitle =
    job.status === 'done'
      ? [
          job.durationMs > 0 ? formatDuration(job.durationMs) : null,
          formatBytes(job.file.size),
          mute ? 'Muted' : null,
          reverse ? 'Reversed' : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : '';

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {!SPEED_SUPPORTED && (
        <Card>
          <Text style={{ color: t.danger }}>
            Video speed & mute is only available on Android for now.
          </Text>
        </Card>
      )}

      {!input ? (
        <Card>
          <Text muted>
            Speed up, slow down, mute audio or reverse a video. Everything stays on your phone.
          </Text>
          <Button label="From gallery" onPress={chooseFromGallery} disabled={busy} />
          <Button
            label="From files"
            variant="secondary"
            onPress={chooseFromFiles}
            disabled={busy}
          />
        </Card>
      ) : (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {input.name}
            </Text>
            <Text muted>
              {[
                input.size > 0 ? formatBytes(input.size) : null,
                input.width > 0 && input.height > 0 ? `${input.width}×${input.height}` : null,
                input.durationMs > 0 ? formatDuration(input.durationMs) : 'Reading length…',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </Card>

          <Text variant="heading">Playback speed</Text>
          <View style={[styles.speedTrack, { backgroundColor: t.surface, borderColor: t.border }]}>
            {SPEED_ROWS.map((row, rowIndex) => (
              <View key={rowIndex} style={styles.speedRow}>
                {row.map((preset) => {
                  const selected = preset.value === speed;
                  return (
                    <Pressable
                      key={preset.value}
                      accessibilityRole="radio"
                      accessibilityState={{ selected, disabled: busy }}
                      disabled={busy}
                      onPress={() => {
                        setSpeed(preset.value);
                        resetResult();
                      }}
                      style={({ pressed }) => [
                        styles.speedOption,
                        selected ? [{ backgroundColor: t.card }, cardShadow(t)] : null,
                        { opacity: busy ? 0.45 : pressed ? 0.8 : 1 },
                      ]}
                    >
                      <Text
                        variant="heading"
                        style={{ color: selected ? t.accent : t.text, fontWeight: '700' }}
                      >
                        {preset.label}
                      </Text>
                      <Text variant="caption" muted numberOfLines={1}>
                        {preset.hint}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          <Card>
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text>Mute audio</Text>
                <Text variant="caption" muted>
                  {speed === 1 && !reverse
                    ? 'Instant — strips audio without re-encoding.'
                    : 'Remove the audio track from the output.'}
                </Text>
              </View>
              <Switch
                value={mute}
                onValueChange={(v) => {
                  setMute(v);
                  resetResult();
                }}
                disabled={busy}
                trackColor={{ true: t.accent, false: t.border }}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: t.border }]} />

            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text>Reverse clip</Text>
                <Text variant="caption" muted>
                  Play backwards (best for short clips).
                </Text>
              </View>
              <Switch
                value={reverse}
                onValueChange={(v) => {
                  setReverse(v);
                  resetResult();
                }}
                disabled={busy}
                trackColor={{ true: t.accent, false: t.border }}
              />
            </View>
          </Card>

          <Text variant="caption" muted>
            {hasChanges
              ? summaryParts.join(' · ')
              : 'Pick a speed, mute audio, or turn on reverse.'}
          </Text>

          {busy ? (
            <Card>
              <Text>
                {fastCopy ? 'Removing audio…' : `Processing… ${Math.round(job.progress * 100)}%`}
              </Text>
              <ProgressBar progress={job.progress} />
              <Text variant="caption" muted>
                Keep the app open until it finishes.
              </Text>
              <Button label="Cancel" variant="danger" onPress={() => cancelRef.current?.()} />
            </Card>
          ) : (
            <Button
              label={fastCopy ? 'Mute video' : 'Export video'}
              icon={fastCopy ? 'volume-off' : 'speedometer'}
              onPress={start}
              disabled={!SPEED_SUPPORTED || !hasChanges}
            />
          )}

          {job.status === 'done' && (
            <>
              <OutputCard
                title="Video ready"
                subtitle={doneSubtitle}
                files={[job.file]}
                mimeType={VIDEO_MIME}
              />
              <Button
                label={savedToGallery ? 'Saved to gallery' : 'Save to gallery'}
                variant="secondary"
                icon={savedToGallery ? 'check' : 'download-outline'}
                loading={savingGallery}
                disabled={savedToGallery}
                onPress={() => onSaveGallery(job.file.uri)}
              />
            </>
          )}

          {job.status === 'error' && (
            <Card>
              <Text style={{ color: t.danger }}>{job.message}</Text>
            </Card>
          )}

          {!busy && (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label="From gallery" variant="secondary" onPress={chooseFromGallery} />
              </View>
              <View style={styles.flex}>
                <Button label="From files" variant="secondary" onPress={chooseFromFiles} />
              </View>
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  speedTrack: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  speedRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  speedOption: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
});

import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import {
  deleteFile,
  parseSharedFiles,
  pickAudioFile,
  pickVideo,
  pickVideoFile,
  saveVideoToGallery,
} from '@/core/media';
import {
  Button,
  Card,
  Chips,
  IconButton,
  OutputCard,
  ProgressBar,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import {
  clampGainDb,
  detectMediaKind,
  FADE_OPTIONS,
  formatGain,
  GAIN_PRESETS,
  GAIN_STEP_DB,
  isNoop,
  LOUDNESS_TARGETS,
  loudnessTarget,
  VOLUME_MODE_OPTIONS,
  type LoudnessTargetId,
  type MediaKind,
  type VolumeMode,
} from '@everything/media/ffmpeg/volume';
import { formatBytes, formatDuration } from '@everything/shared';

import { usePlayToggle } from '../hooks/usePlayToggle';
import { processVolume, VOLUME_SUPPORTED, type VolumeResult } from '../lib/engine';
import { manifest } from '../manifest';

const KEEP_AWAKE_TAG = 'audio-volume';

type Input = { uri: string; name: string; size: number; kind: MediaKind; durationMs: number };

type Job =
  | { status: 'idle' }
  | { status: 'running'; progress: number }
  | { status: 'done'; result: VolumeResult }
  | { status: 'error'; message: string };

const MODES = VOLUME_MODE_OPTIONS.map((o) => ({ value: o.value, label: o.label }));
const TARGETS = LOUDNESS_TARGETS.map((o) => ({ value: o.value, label: `${o.label} ${o.hint}` }));
const FADES = FADE_OPTIONS.map((s) => ({ value: String(s), label: s === 0 ? 'Off' : `${s} s` }));
const GAIN_CHIPS = GAIN_PRESETS.map((db) => ({ value: String(db), label: formatGain(db) }));

const lufs = (n: number) => `${n.toFixed(1).replace('-', '−')} LUFS`;

function sharedInput(raw?: string): Input | null {
  const first = parseSharedFiles(raw)[0];
  if (!first) return null;
  const kind = detectMediaKind(first.name, first.mimeType);
  if (!kind) return null;
  return { uri: first.uri, name: first.name, size: first.size, kind, durationMs: 0 };
}

export function AudioVolumeScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [input, setInput] = useState<Input | null>(() => sharedInput(shared));
  const [mode, setMode] = useState<VolumeMode>('gain');
  const [gainDb, setGainDb] = useState(6);
  const [target, setTarget] = useState<LoudnessTargetId>('voice');
  const [fadeIn, setFadeIn] = useState('0');
  const [fadeOut, setFadeOut] = useState('0');
  const [job, setJob] = useState<Job>({ status: 'idle' });
  const [savedUri, setSavedUri] = useState<string | null>(null);
  const [savingGallery, setSavingGallery] = useState(false);
  const cancelRef = useRef<(() => void) | null>(null);
  const outputUriRef = useRef<string | null>(null);

  const resultUri = job.status === 'done' ? job.result.file.uri : null;
  const original = usePlayToggle(input?.uri ?? null);
  const after = usePlayToggle(resultUri);

  // Stop FFmpeg and drop the temp output when leaving the screen.
  useEffect(
    () => () => {
      cancelRef.current?.();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      if (outputUriRef.current) deleteFile(outputUriRef.current);
    },
    [],
  );

  const busy = job.status === 'running';
  const options = {
    mode,
    gainDb,
    target,
    fadeInSec: Number(fadeIn),
    fadeOutSec: Number(fadeOut),
  };
  const noop = isNoop(options);

  const discardOutput = () => {
    if (outputUriRef.current) {
      deleteFile(outputUriRef.current);
      outputUriRef.current = null;
    }
    setSavedUri(null);
  };

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      if (!busy) setJob({ status: 'idle' });
    };

  const choose = (next: Input) => {
    discardOutput();
    original.stop();
    setInput(next);
    setJob({ status: 'idle' });
  };

  const chooseAudio = async () => {
    const f = await pickAudioFile();
    if (f) choose({ uri: f.uri, name: f.name, size: f.size, kind: 'audio', durationMs: 0 });
  };
  const chooseVideoGallery = async () => {
    const v = await pickVideo();
    if (v) {
      choose({ uri: v.uri, name: v.name, size: v.size, kind: 'video', durationMs: v.durationMs });
    }
  };
  const chooseVideoFile = async () => {
    const f = await pickVideoFile();
    if (f) choose({ uri: f.uri, name: f.name, size: f.size, kind: 'video', durationMs: 0 });
  };

  const start = async () => {
    if (!input || noop || busy) return;
    discardOutput();
    original.stop();
    setJob({ status: 'running', progress: 0 });
    await activateKeepAwakeAsync(KEEP_AWAKE_TAG);
    const current = processVolume(input, options, (progress) =>
      setJob((j) => (j.status === 'running' ? { status: 'running', progress } : j)),
    );
    cancelRef.current = current.cancel;
    try {
      const result = await current.result;
      outputUriRef.current = result.file.uri;
      setJob({ status: 'done', result });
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
      if (await saveVideoToGallery(uri)) setSavedUri(uri);
      else Alert.alert('Permission needed', 'Allow access to save videos to your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSavingGallery(false);
    }
  };

  const result = job.status === 'done' ? job.result : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {!VOLUME_SUPPORTED && (
        <Card>
          <Text style={{ color: t.danger }}>
            Volume booster is only available on Android for now.
          </Text>
        </Card>
      )}

      <Card>
        {input ? (
          <>
            <Text variant="heading" numberOfLines={1}>
              {input.name}
            </Text>
            <Text muted>
              {[
                input.kind === 'video' ? 'Video (picture kept as is)' : 'Audio',
                input.size > 0 ? formatBytes(input.size) : null,
                input.durationMs > 0 ? formatDuration(input.durationMs) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Button
              label={original.isPlaying ? 'Pause original' : 'Play original'}
              icon={original.isPlaying ? 'pause' : 'play'}
              variant="secondary"
              onPress={original.toggle}
            />
          </>
        ) : (
          <Text muted>
            Make a song, voice note or a video’s sound louder, quieter or evenly loud. Everything
            stays on your phone.
          </Text>
        )}
        <View style={styles.pickRow}>
          <View style={styles.flex}>
            <Button
              label="Audio"
              icon="music-note-outline"
              variant={input ? 'secondary' : 'primary'}
              disabled={busy}
              onPress={chooseAudio}
            />
          </View>
          <View style={styles.flex}>
            <Button
              label="Video"
              icon="video-outline"
              variant={input ? 'secondary' : 'primary'}
              disabled={busy}
              onPress={chooseVideoGallery}
            />
          </View>
        </View>
        <Button
          label="Video from files"
          variant="secondary"
          disabled={busy}
          onPress={chooseVideoFile}
        />
      </Card>

      {input && (
        <>
          <Text variant="heading">Mode</Text>
          <Segmented options={MODES} value={mode} onChange={change(setMode)} disabled={busy} />

          {mode === 'gain' ? (
            <>
              <View style={styles.stepper}>
                <IconButton
                  icon="minus"
                  label="Quieter"
                  disabled={busy}
                  onPress={() => change(setGainDb)(clampGainDb(gainDb - GAIN_STEP_DB))}
                />
                <Text variant="title" accessibilityLiveRegion="polite">
                  {formatGain(gainDb)}
                </Text>
                <IconButton
                  icon="plus"
                  label="Louder"
                  disabled={busy}
                  onPress={() => change(setGainDb)(clampGainDb(gainDb + GAIN_STEP_DB))}
                />
              </View>
              <Chips
                options={GAIN_CHIPS}
                value={String(gainDb)}
                onChange={(v) => change(setGainDb)(Number(v))}
                disabled={busy}
                minWidth="30%"
              />
              <Text variant="caption" muted>
                {gainDb > 0
                  ? 'Boosts go through a limiter that holds peaks just under the maximum, so loud parts don’t crackle.'
                  : '+6 dB sounds about twice as loud; −6 dB about half.'}
              </Text>
            </>
          ) : (
            <>
              <Chips
                options={TARGETS}
                value={target}
                onChange={change(setTarget)}
                disabled={busy}
                minWidth="45%"
              />
              <Text variant="caption" muted>
                EBU R128 loudness normalization in two passes: the whole file is measured first,
                then one even gain brings it to {loudnessTarget(target).hint}.
              </Text>
            </>
          )}

          <Text variant="heading">Fade in</Text>
          <Segmented options={FADES} value={fadeIn} onChange={change(setFadeIn)} disabled={busy} />
          <Text variant="heading">Fade out</Text>
          <Segmented
            options={FADES}
            value={fadeOut}
            onChange={change(setFadeOut)}
            disabled={busy}
          />

          {job.status === 'running' ? (
            <Card>
              <Text>
                {mode === 'normalize' && job.progress < 0.4 ? 'Measuring loudness…' : 'Processing…'}{' '}
                {Math.round(job.progress * 100)}%
              </Text>
              <ProgressBar progress={job.progress} />
              <Button label="Cancel" variant="danger" onPress={() => cancelRef.current?.()} />
            </Card>
          ) : (
            <Button
              label={mode === 'normalize' ? 'Normalize' : 'Apply'}
              icon="volume-high"
              disabled={noop || !VOLUME_SUPPORTED}
              onPress={start}
            />
          )}
          {noop && <Text muted>Pick a volume change, Normalize or a fade.</Text>}
        </>
      )}

      {result && (
        <>
          <OutputCard
            title={result.kind === 'video' ? 'Video ready' : 'Audio ready'}
            subtitle={[
              input && input.size > 0
                ? `${formatBytes(input.size)} → ${formatBytes(result.file.size)}`
                : null,
              mode === 'normalize'
                ? result.measured
                  ? `${lufs(result.measured.inputI)} → ${lufs(loudnessTarget(target).i)}`
                  : `Normalized to ${lufs(loudnessTarget(target).i)} (single pass)`
                : formatGain(gainDb),
              result.fadeOutSkipped ? 'fade out skipped (length unknown)' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            files={[result.file]}
            mimeType={result.mimeType}
          />
          <Button
            label={after.isPlaying ? 'Pause result' : 'Play result'}
            icon={after.isPlaying ? 'pause' : 'play'}
            onPress={() => {
              original.stop();
              after.toggle();
            }}
          />
          {result.kind === 'video' && (
            <Button
              label={savedUri === result.file.uri ? 'Saved to gallery' : 'Save to gallery'}
              variant="secondary"
              loading={savingGallery}
              disabled={savedUri === result.file.uri}
              onPress={() => onSaveGallery(result.file.uri)}
            />
          )}
        </>
      )}

      {job.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{job.message}</Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pickRow: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
  },
});

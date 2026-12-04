import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { parseSharedFiles, pickAudioFile, pickVideoFile, type OutputFile } from '@/core/media';
import {
  Button,
  Card,
  OutputCard,
  ProgressBar,
  Screen,
  Segmented,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { copyTarget, type Bitrate, type CutFormat } from '@everything/media/ffmpeg/audio-cut';
import {
  fullSelection,
  ringtoneSelection,
  withEnd,
  withStart,
  type Selection,
} from '@everything/media/audio/cut-selection';
import { formatBytes, formatTimestamp } from '@everything/shared';

import { AudioTimeline } from '../components/AudioTimeline';
import { EdgeControls } from '../components/EdgeControls';
import { useAudioPreview } from '../hooks/useAudioPreview';
import { CUT_SUPPORTED, cutAudio } from '../lib/engine';
import { manifest } from '../manifest';

type Source = { uri: string; name: string; size: number };

type Job =
  | { status: 'idle' }
  | { status: 'running'; progress: number }
  | { status: 'done'; file: OutputFile; mimeType: string }
  | { status: 'error'; message: string };

const FADE_SEC = 1.5;

const BITRATES = [
  { value: '128', label: '128 kbps', hint: 'Smaller' },
  { value: '192', label: '192 kbps', hint: 'Better' },
] as const satisfies readonly { value: Bitrate; label: string; hint: string }[];

export function AudioCutScreen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [source, setSource] = useState<Source | null>(() => parseSharedFiles(shared)[0] ?? null);
  const [durationMs, setDurationMs] = useState(0);
  const [sel, setSel] = useState<Selection>({ startMs: 0, endMs: 0 });
  const [fadeIn, setFadeIn] = useState(false);
  const [fadeOut, setFadeOut] = useState(false);
  const [format, setFormat] = useState<CutFormat>('m4a');
  const [bitrate, setBitrate] = useState<Bitrate>('192');
  const [job, setJob] = useState<Job>({ status: 'idle' });
  const cancelRef = useRef<(() => void) | null>(null);

  const preview = useAudioPreview(source?.uri ?? null, (ms) => {
    setDurationMs(ms);
    setSel(fullSelection(ms));
  });

  const busy = job.status === 'running';
  const lengthMs = Math.max(0, sel.endMs - sel.startMs);
  const canCopy = !fadeIn && !fadeOut && source !== null && copyTarget(source.name) !== null;
  const effectiveFormat: CutFormat = format === 'copy' && !canCopy ? 'm4a' : format;
  const formatOptions: { value: CutFormat; label: string; hint?: string }[] = [
    { value: 'm4a', label: 'M4A', hint: 'AAC' },
    { value: 'mp3', label: 'MP3' },
  ];
  if (canCopy) formatOptions.push({ value: 'copy', label: 'Original', hint: 'Same as source' });

  const reset = () => {
    if (!busy) setJob({ status: 'idle' });
  };

  const choose = async (pick: () => Promise<Source | null>) => {
    const picked = await pick();
    if (!picked) return;
    preview.pause();
    setSource({ uri: picked.uri, name: picked.name, size: picked.size });
    setDurationMs(0);
    setSel({ startMs: 0, endMs: 0 });
    setJob({ status: 'idle' });
  };

  const updateSel = (next: Selection) => {
    setSel(next);
    reset();
  };

  const changeStart = (ms: number) => {
    const next = withStart(sel, ms);
    updateSel(next);
    preview.seekTo(next.startMs);
  };

  const changeEnd = (ms: number) => {
    const next = withEnd(sel, ms, durationMs);
    updateSel(next);
    preview.seekTo(next.endMs);
  };

  const start = () => {
    if (!source || lengthMs <= 0) return;
    preview.pause();
    setJob({ status: 'running', progress: 0 });
    const cut = cutAudio(
      source.uri,
      source.name,
      {
        startSec: sel.startMs / 1000,
        lengthSec: lengthMs / 1000,
        fadeInSec: fadeIn ? FADE_SEC : 0,
        fadeOutSec: fadeOut ? FADE_SEC : 0,
        format: effectiveFormat,
        bitrate,
      },
      (progress) => setJob((j) => (j.status === 'running' ? { status: 'running', progress } : j)),
    );
    cancelRef.current = cut.cancel;
    cut.result.then(
      ({ file, mimeType }) => setJob({ status: 'done', file, mimeType }),
      (e: unknown) => {
        const message = e instanceof Error ? e.message : String(e);
        setJob(/cancel/i.test(message) ? { status: 'idle' } : { status: 'error', message });
      },
    );
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {!CUT_SUPPORTED && (
        <Card>
          <Text style={{ color: t.danger }}>
            Audio cutter is only available on Android for now.
          </Text>
        </Card>
      )}

      <Text muted>Keep part of a song or recording — or cut the sound out of a video.</Text>

      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={source ? 'Another audio' : 'Audio file'}
            variant={source ? 'secondary' : 'primary'}
            icon="music-note-outline"
            onPress={() => choose(pickAudioFile)}
            disabled={busy}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label="From video"
            variant="secondary"
            onPress={() => choose(pickVideoFile)}
            disabled={busy}
          />
        </View>
      </View>

      {source && (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {source.name}
            </Text>
            <Text muted>
              {formatBytes(source.size)}
              {durationMs > 0 ? ` · ${formatTimestamp(durationMs)}` : ' · loading…'}
            </Text>
          </Card>

          {durationMs > 0 && (
            <>
              <Card>
                <View style={styles.between}>
                  <Text variant="heading">Selection</Text>
                  <Text variant="heading" style={{ color: t.accent }}>
                    {formatTimestamp(lengthMs)}
                  </Text>
                </View>

                <AudioTimeline
                  durationMs={durationMs}
                  startMs={sel.startMs}
                  endMs={sel.endMs}
                  currentTimeMs={preview.currentTimeMs}
                  disabled={busy}
                  onChangeStart={changeStart}
                  onChangeEnd={changeEnd}
                  onSeek={preview.seekTo}
                />

                <Text variant="caption" muted>
                  Playhead {formatTimestamp(preview.currentTimeMs)} · tap the bar to seek, drag the
                  handles to select.
                </Text>

                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button
                      label={preview.isPlaying ? 'Pause' : 'Play'}
                      variant="secondary"
                      icon={preview.isPlaying ? 'pause' : 'play'}
                      onPress={preview.togglePlay}
                      disabled={busy}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      label="Play selection"
                      variant="secondary"
                      icon="play-circle-outline"
                      onPress={() => preview.playRange(sel.startMs, sel.endMs)}
                      disabled={busy}
                    />
                  </View>
                </View>

                <EdgeControls
                  title="Start"
                  valueMs={sel.startMs}
                  disabled={busy}
                  onChange={changeStart}
                  onSetAtPlayhead={() => changeStart(preview.currentTimeMs)}
                />
                <EdgeControls
                  title="End"
                  valueMs={sel.endMs}
                  disabled={busy}
                  onChange={changeEnd}
                  onSetAtPlayhead={() => changeEnd(preview.currentTimeMs)}
                />

                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button
                      label="Ringtone (30 s)"
                      variant="secondary"
                      icon="bell-ring-outline"
                      onPress={() => updateSel(ringtoneSelection(durationMs))}
                      disabled={busy}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      label="Whole file"
                      variant="secondary"
                      onPress={() => updateSel(fullSelection(durationMs))}
                      disabled={busy}
                    />
                  </View>
                </View>
              </Card>

              <Card>
                <ToggleRow
                  label={`Fade in (${FADE_SEC} s)`}
                  value={fadeIn}
                  disabled={busy}
                  onChange={(v) => {
                    setFadeIn(v);
                    reset();
                  }}
                />
                <ToggleRow
                  label={`Fade out (${FADE_SEC} s)`}
                  value={fadeOut}
                  disabled={busy}
                  onChange={(v) => {
                    setFadeOut(v);
                    reset();
                  }}
                />
              </Card>

              <Text variant="heading">Format</Text>
              <Segmented
                options={formatOptions}
                value={effectiveFormat}
                onChange={(v) => {
                  setFormat(v);
                  reset();
                }}
                disabled={busy}
              />
              {effectiveFormat === 'copy' ? (
                <Text variant="caption" muted>
                  Copies the original audio without re-encoding: fastest, no quality loss. Cuts may
                  shift slightly to the nearest audio frame.
                </Text>
              ) : (
                <Segmented
                  options={BITRATES}
                  value={bitrate}
                  onChange={(v) => {
                    setBitrate(v);
                    reset();
                  }}
                  disabled={busy}
                />
              )}
              {!canCopy && (fadeIn || fadeOut) && (
                <Text variant="caption" muted>
                  Turn fades off to keep the original format without re-encoding.
                </Text>
              )}

              {job.status === 'running' ? (
                <Card>
                  <Text>Cutting… {Math.round(job.progress * 100)}%</Text>
                  <ProgressBar progress={job.progress} />
                  <Button label="Cancel" variant="danger" onPress={() => cancelRef.current?.()} />
                </Card>
              ) : (
                <Button
                  label="Cut audio"
                  icon="content-cut"
                  onPress={start}
                  disabled={!CUT_SUPPORTED || lengthMs <= 0}
                />
              )}
            </>
          )}

          {job.status === 'done' && (
            <OutputCard
              title="Clip ready"
              subtitle={`${formatTimestamp(lengthMs)} · ${formatBytes(job.file.size)}`}
              files={[job.file]}
              mimeType={job.mimeType}
            />
          )}

          {job.status === 'error' && (
            <Card>
              <Text style={{ color: t.danger }}>{job.message}</Text>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

function ToggleRow({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.between}>
      <Text>{label}</Text>
      <Switch value={value} onValueChange={onChange} disabled={disabled} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});

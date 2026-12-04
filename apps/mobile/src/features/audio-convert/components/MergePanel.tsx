import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';

import { pickAudioFiles } from '@/core/media';
import {
  Button,
  Card,
  OutputCard,
  ProgressBar,
  ReorderList,
  Segmented,
  Text,
  useTheme,
} from '@/core/ui';
import {
  CROSSFADES,
  crossfadeAllowed,
  MAX_MERGE,
  mergedDurationSec,
  MIN_MERGE,
  type CrossfadeSec,
  type EncodeOptions,
} from '@everything/media/ffmpeg/audio-convert';
import { formatBytes, formatDuration } from '@everything/shared';

import { useAudioItems, type AudioItem } from '../hooks/useAudioItems';
import { AUDIO_CONVERT_SUPPORTED, mergeAudio, type AudioResult } from '../lib/engine';

const KEEP_AWAKE_TAG = 'audio-merge';

type Job =
  | { status: 'idle' }
  | { status: 'running'; progress: number }
  | { status: 'done'; output: AudioResult }
  | { status: 'error'; message: string };

type CrossfadeValue = `${CrossfadeSec}`;

const CROSSFADE_OPTIONS: readonly { value: CrossfadeValue; label: string }[] = CROSSFADES.map(
  (s) => ({ value: `${s}` as CrossfadeValue, label: s === 0 ? 'Off' : `${s}s` }),
);

type Props = {
  initial: readonly AudioItem[];
  options: EncodeOptions;
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
};

export function MergePanel({ initial, options, busy, onBusyChange }: Props) {
  const t = useTheme();
  const { items, setItems, add } = useAudioItems(initial, MAX_MERGE);
  const [crossfade, setCrossfade] = useState<CrossfadeValue>('0');
  const [job, setJob] = useState<Job>({ status: 'idle' });
  const cancelRef = useRef<(() => void) | null>(null);

  // Stop a running merge when leaving the screen.
  useEffect(
    () => () => {
      cancelRef.current?.();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    },
    [],
  );

  const resetResult = () => {
    if (!busy) setJob({ status: 'idle' });
  };

  const pick = async () => {
    const picked = await pickAudioFiles();
    if (picked.length === 0) return;
    add(picked);
    resetResult();
  };

  const durations = items.map((i) => i.durationMs);
  const crossfadeSec = Number(crossfade);
  const fadeOk = crossfadeAllowed(durations, crossfadeSec);
  const totalSec = mergedDurationSec(durations, crossfadeSec);
  const full = items.length >= MAX_MERGE;
  const canMerge = items.length >= MIN_MERGE && fadeOk && AUDIO_CONVERT_SUPPORTED;

  const start = async () => {
    if (busy || !canMerge) return;
    onBusyChange(true);
    setJob({ status: 'running', progress: 0 });
    await activateKeepAwakeAsync(KEEP_AWAKE_TAG);
    const merge = mergeAudio(items, options, crossfadeSec, (progress) =>
      setJob((j) => (j.status === 'running' ? { status: 'running', progress } : j)),
    );
    cancelRef.current = merge.cancel;
    try {
      setJob({ status: 'done', output: await merge.result });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setJob(/cancel/i.test(message) ? { status: 'idle' } : { status: 'error', message });
    } finally {
      cancelRef.current = null;
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      onBusyChange(false);
    }
  };

  return (
    <>
      <Text muted>
        Add {MIN_MERGE}–{MAX_MERGE} audio files, put them in order, then join them into one.
      </Text>

      <ReorderList
        items={items}
        keyOf={(i) => i.id}
        disabled={busy}
        onChange={(next) => {
          setItems(next);
          resetResult();
        }}
        renderItem={(i) => (
          <>
            <Text numberOfLines={1}>{i.name}</Text>
            <Text variant="caption" muted>
              {[
                i.durationMs > 0 ? formatDuration(i.durationMs) : null,
                i.size > 0 ? formatBytes(i.size) : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'Reading…'}
            </Text>
          </>
        )}
      />

      <Button
        label={items.length ? 'Add more audio' : 'Choose audio files'}
        icon="music-note-plus"
        variant={items.length ? 'secondary' : 'primary'}
        onPress={pick}
        disabled={busy || full}
      />
      {full && (
        <Text variant="caption" muted>
          That’s the maximum of {MAX_MERGE} files.
        </Text>
      )}

      {items.length >= MIN_MERGE && (
        <Card>
          <Text variant="heading">Crossfade</Text>
          <Segmented
            options={CROSSFADE_OPTIONS}
            value={crossfade}
            onChange={(v) => {
              setCrossfade(v);
              resetResult();
            }}
            disabled={busy}
          />
          {!fadeOk && (
            <Text variant="caption" style={{ color: t.danger }}>
              Every file must be known and longer than {crossfadeSec * 2}s for this crossfade.
            </Text>
          )}
          {totalSec > 0 && (
            <Text variant="caption" muted>
              Total length about {formatDuration(totalSec * 1000)}
            </Text>
          )}
        </Card>
      )}

      {job.status === 'running' ? (
        <Card>
          <Text>Merging… {Math.round(job.progress * 100)}%</Text>
          <ProgressBar progress={job.progress} />
          <Text variant="caption" muted>
            Keep the app open until it finishes.
          </Text>
          <Button label="Cancel" variant="danger" onPress={() => cancelRef.current?.()} />
        </Card>
      ) : (
        items.length > 0 && (
          <Button
            label={`Merge ${items.length} files`}
            icon="call-merge"
            onPress={start}
            disabled={!canMerge || busy}
          />
        )
      )}

      {job.status === 'done' && (
        <OutputCard
          title="Merged audio ready"
          subtitle={job.output.durationMs > 0 ? formatDuration(job.output.durationMs) : undefined}
          files={[job.output.file]}
          mimeType={job.output.mimeType}
        />
      )}

      {job.status === 'error' && (
        <Card>
          <Text style={{ color: t.danger }}>{job.message}</Text>
        </Card>
      )}
    </>
  );
}

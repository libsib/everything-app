import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { pickAudioFiles, ZIP_MIME, type OutputFile } from '@/core/media';
import {
  Button,
  Card,
  IconButton,
  OutputCard,
  ProgressBar,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { FORMATS, type EncodeOptions } from '@everything/media/ffmpeg/audio-convert';
import { formatBytes, formatDuration } from '@everything/shared';

import { useAudioItems, type AudioItem } from '../hooks/useAudioItems';
import {
  AUDIO_CONVERT_SUPPORTED,
  convertAudio,
  zipOutputs,
  type AudioJob,
  type AudioResult,
} from '../lib/engine';

const KEEP_AWAKE_TAG = 'audio-convert';

type ItemState =
  | { status: 'running'; progress: number }
  | { status: 'done'; output: AudioResult }
  | { status: 'error'; message: string };

type Props = {
  initial: readonly AudioItem[];
  options: EncodeOptions;
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
};

export function ConvertPanel({ initial, options, busy, onBusyChange }: Props) {
  const t = useTheme();
  const { items, setItems, add } = useAudioItems(initial);
  const [states, setStates] = useState<Record<string, ItemState>>({});
  const [zip, setZip] = useState<OutputFile | null>(null);
  const [zipping, setZipping] = useState(false);
  const jobRef = useRef<AudioJob | null>(null);
  const stopRef = useRef(false);

  // Stop a running batch when leaving the screen.
  useEffect(
    () => () => {
      stopRef.current = true;
      jobRef.current?.cancel();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    },
    [],
  );

  const setItemState = (id: string, s: ItemState) => setStates((prev) => ({ ...prev, [id]: s }));

  const pick = async () => {
    const picked = await pickAudioFiles();
    if (picked.length === 0) return;
    add(picked);
  };

  const remove = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    setStates(({ [id]: _removed, ...rest }) => rest);
  };

  const start = async () => {
    if (busy || items.length === 0) return;
    const queue = [...items];
    stopRef.current = false;
    setStates({});
    setZip(null);
    onBusyChange(true);
    await activateKeepAwakeAsync(KEEP_AWAKE_TAG);

    try {
      for (const item of queue) {
        if (stopRef.current) break;
        setItemState(item.id, { status: 'running', progress: 0 });
        const job = convertAudio(item, options, (progress) =>
          setStates((prev) =>
            prev[item.id]?.status === 'running'
              ? { ...prev, [item.id]: { status: 'running', progress } }
              : prev,
          ),
        );
        jobRef.current = job;
        try {
          const output = await job.result;
          setItemState(item.id, { status: 'done', output });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          if (stopRef.current || /cancel/i.test(message)) {
            setStates(({ [item.id]: _cancelled, ...rest }) => rest);
            break;
          }
          setItemState(item.id, { status: 'error', message });
        } finally {
          jobRef.current = null;
        }
      }
    } finally {
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      onBusyChange(false);
    }
  };

  const cancel = () => {
    stopRef.current = true;
    jobRef.current?.cancel();
  };

  const outputs = items.flatMap((i) => {
    const s = states[i.id];
    return s?.status === 'done' ? [s.output.file] : [];
  });

  const makeZip = async () => {
    if (outputs.length < 2 || zipping) return;
    setZipping(true);
    try {
      setZip(await zipOutputs(outputs, `audio-${FORMATS[options.format].label.toLowerCase()}`));
    } catch (e) {
      Alert.alert('Could not create ZIP', e instanceof Error ? e.message : String(e));
    } finally {
      setZipping(false);
    }
  };

  const doneCount = outputs.length;
  const finished = items.filter((i) => {
    const s = states[i.id]?.status;
    return s === 'done' || s === 'error';
  }).length;
  const runningState = items
    .map((i) => states[i.id])
    .find((s): s is Extract<ItemState, { status: 'running' }> => s?.status === 'running');
  const overall = items.length > 0 ? (finished + (runningState?.progress ?? 0)) / items.length : 0;

  return (
    <>
      <Text muted>
        Pick one or more audio files. Each one is converted on-device, one after another.
      </Text>

      {items.map((item) => {
        const s = states[item.id];
        return (
          <View key={item.id} style={{ gap: spacing.sm }}>
            <Card>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text numberOfLines={1}>{item.name}</Text>
                  <Text variant="caption" muted>
                    {[
                      item.size > 0 ? formatBytes(item.size) : null,
                      item.durationMs > 0 ? formatDuration(item.durationMs) : null,
                      s?.status === 'done' ? `→ ${formatBytes(s.output.file.size)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <IconButton
                  icon="close"
                  label="Remove"
                  disabled={busy}
                  onPress={() => remove(item.id)}
                />
              </View>
              {s?.status === 'running' && (
                <>
                  <Text variant="caption">Converting… {Math.round(s.progress * 100)}%</Text>
                  <ProgressBar progress={s.progress} />
                </>
              )}
              {s?.status === 'error' && (
                <Text variant="caption" style={{ color: t.danger }}>
                  {s.message}
                </Text>
              )}
            </Card>
            {s?.status === 'done' && (
              <OutputCard
                title="Converted"
                subtitle={
                  item.size > 0
                    ? `${formatBytes(item.size)} → ${formatBytes(s.output.file.size)}`
                    : undefined
                }
                files={[s.output.file]}
                mimeType={s.output.mimeType}
              />
            )}
          </View>
        );
      })}

      <Button
        label={items.length ? 'Add more audio' : 'Choose audio files'}
        icon="music-note-plus"
        variant={items.length ? 'secondary' : 'primary'}
        onPress={pick}
        disabled={busy}
      />

      {busy ? (
        <Card>
          <Text>
            Converting {Math.min(finished + 1, items.length)} of {items.length}…{' '}
            {Math.round(overall * 100)}%
          </Text>
          <ProgressBar progress={overall} />
          <Text variant="caption" muted>
            Keep the app open until it finishes.
          </Text>
          <Button label="Cancel" variant="danger" onPress={cancel} />
        </Card>
      ) : (
        items.length > 0 && (
          <Button
            label={items.length > 1 ? `Convert ${items.length} files` : 'Convert'}
            icon="swap-horizontal"
            onPress={start}
            disabled={!AUDIO_CONVERT_SUPPORTED}
          />
        )
      )}

      {!busy && doneCount >= 2 && !zip && (
        <Button
          label={`Save all ${doneCount} as ZIP`}
          icon="folder-zip-outline"
          variant="secondary"
          onPress={makeZip}
          loading={zipping}
        />
      )}

      {zip && (
        <OutputCard
          title="ZIP ready"
          subtitle={`${doneCount} files`}
          files={[zip]}
          mimeType={ZIP_MIME}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});

import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  deleteFile,
  parseSharedFiles,
  pickVideo,
  pickVideoFile,
  toPickedVideo,
  type PickedVideo,
} from '@/core/media';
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
import {
  MP3_BITRATE_OPTIONS,
  MP3_MIME,
  type Mp3Bitrate,
} from '@everything/media/ffmpeg/video-to-mp3';
import { formatBytes, formatDuration } from '@everything/shared';

import {
  convertVideoToMp3,
  readVideoMeta,
  VIDEO_TO_MP3_SUPPORTED,
  type Mp3Job,
  type Mp3Result,
} from '../lib/engine';
import { manifest } from '../manifest';

const KEEP_AWAKE_TAG = 'video-to-mp3';

type ScreenState =
  | { status: 'idle' }
  | { status: 'ready'; input: PickedVideo }
  | { status: 'converting'; input: PickedVideo; progress: number }
  | { status: 'done'; input: PickedVideo; output: Mp3Result }
  | { status: 'error'; input: PickedVideo; message: string };

export function VideoToMp3Screen() {
  const t = useTheme();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initialInput] = useState(() => {
    const first = parseSharedFiles(shared)[0];
    return first ? toPickedVideo(first) : null;
  });

  const [state, setState] = useState<ScreenState>(() =>
    initialInput ? { status: 'ready', input: initialInput } : { status: 'idle' },
  );
  const [bitrate, setBitrate] = useState<Mp3Bitrate>('192');
  const jobRef = useRef<Mp3Job | null>(null);
  const outputUriRef = useRef<string | null>(null);

  const discardOutput = useCallback(() => {
    if (outputUriRef.current) deleteFile(outputUriRef.current);
    outputUriRef.current = null;
  }, []);

  const inputUri = state.status === 'idle' ? null : state.input.uri;
  const inputDurationMs = state.status === 'idle' ? 0 : state.input.durationMs;

  useEffect(() => {
    if (!inputUri || inputDurationMs > 0) return;
    let active = true;
    readVideoMeta(inputUri).then((info) => {
      if (!active || !info) return;
      setState((s) =>
        s.status !== 'idle' && s.input.uri === inputUri
          ? {
              ...s,
              input: {
                ...s.input,
                durationMs: info.durationMs || s.input.durationMs,
                width: info.width || s.input.width,
                height: info.height || s.input.height,
              },
            }
          : s,
      );
    });
    return () => {
      active = false;
    };
  }, [inputUri, inputDurationMs]);

  useEffect(
    () => () => {
      jobRef.current?.cancel();
      jobRef.current = null;
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      discardOutput();
    },
    [discardOutput],
  );

  const busy = state.status === 'converting';

  const setInput = (next: PickedVideo | null) => {
    if (!next || busy) return;
    discardOutput();
    setState({ status: 'ready', input: next });
  };

  const pickFromGallery = async () => {
    setInput(await pickVideo());
  };

  const pickFromFiles = async () => {
    const picked = await pickVideoFile();
    if (!picked) return;
    setInput({
      uri: picked.uri,
      name: picked.name,
      size: picked.size,
      durationMs: 0,
      width: 0,
      height: 0,
    });
  };

  const onBitrateChange = (next: Mp3Bitrate) => {
    setBitrate(next);
    setState((s) =>
      s.status === 'done' || s.status === 'error' ? { status: 'ready', input: s.input } : s,
    );
  };

  const start = async () => {
    if (state.status === 'idle' || state.status === 'converting') return;
    const { input } = state;

    discardOutput();
    setState({ status: 'converting', input, progress: 0 });
    await activateKeepAwakeAsync(KEEP_AWAKE_TAG);

    const current = convertVideoToMp3(
      input.uri,
      input.name,
      input.durationMs,
      bitrate,
      (progress) => setState((s) => (s.status === 'converting' ? { ...s, progress } : s)),
    );
    jobRef.current = current;

    try {
      const output = await current.result;
      if (jobRef.current !== current) {
        deleteFile(output.file.uri);
        return;
      }
      outputUriRef.current = output.file.uri;
      setState({ status: 'done', input, output });
    } catch (e) {
      if (jobRef.current !== current) return;
      const message = e instanceof Error ? e.message : 'Could not export MP3';
      setState(
        /cancel/i.test(message) ? { status: 'ready', input } : { status: 'error', input, message },
      );
    } finally {
      if (jobRef.current === current) jobRef.current = null;
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    }
  };

  const cancel = () => {
    if (state.status !== 'converting') return;
    jobRef.current?.cancel();
    jobRef.current = null;
    deactivateKeepAwake(KEEP_AWAKE_TAG);
    setState({ status: 'ready', input: state.input });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      {!VIDEO_TO_MP3_SUPPORTED && (
        <Card>
          <Text style={{ color: t.danger }}>
            Video to MP3 is only available on Android for now.
          </Text>
        </Card>
      )}

      {state.status === 'idle' ? (
        <Card>
          <Text muted>
            Pick a video from your library or files to export its audio as an MP3 on-device.
          </Text>
          <Button label="Choose from library" onPress={pickFromGallery} />
          <Button label="Browse video file" variant="secondary" onPress={pickFromFiles} />
        </Card>
      ) : (
        <>
          <Card>
            <Text variant="heading" numberOfLines={1}>
              {state.input.name}
            </Text>
            <Text muted>
              {formatBytes(state.input.size)}
              {state.input.width > 0 && state.input.height > 0
                ? ` · ${state.input.width}×${state.input.height}`
                : ''}
              {state.input.durationMs > 0 ? ` · ${formatDuration(state.input.durationMs)}` : ''}
            </Text>
          </Card>

          <Text variant="heading">Quality</Text>
          <Segmented
            options={MP3_BITRATE_OPTIONS}
            value={bitrate}
            onChange={onBitrateChange}
            disabled={busy}
          />

          {busy ? (
            <Card>
              <Text>Exporting MP3… {Math.round(state.progress * 100)}%</Text>
              <ProgressBar progress={state.progress} />
              <Text variant="caption" muted>
                Keep the app open until it finishes.
              </Text>
              <Button label="Cancel" variant="danger" onPress={cancel} />
            </Card>
          ) : (
            <Button
              label="Export MP3"
              icon="file-music-outline"
              onPress={start}
              disabled={!VIDEO_TO_MP3_SUPPORTED}
            />
          )}

          {state.status === 'done' && (
            <OutputCard
              title="MP3 ready"
              subtitle={`${state.output.bitrate} kbps${state.output.durationMs > 0 ? ` · ${formatDuration(state.output.durationMs)}` : ''}`}
              files={[state.output.file]}
              mimeType={MP3_MIME}
            />
          )}

          {state.status === 'error' && (
            <Card>
              <Text style={{ color: t.danger }}>{state.message}</Text>
            </Card>
          )}

          {!busy && (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label="Library" variant="secondary" onPress={pickFromGallery} />
              </View>
              <View style={styles.flex}>
                <Button label="Files" variant="secondary" onPress={pickFromFiles} />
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
});

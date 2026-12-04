import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';

import { deleteFile, fileSize, pickVideo, type PickedVideo } from '@/core/media';
import type { Preset } from '@everything/media/video/compress';

import { compressVideo, readVideoInfo, type CompressJob } from '../lib/engine';

const KEEP_AWAKE_TAG = 'video-compress';

export type CompressResult = { uri: string; size: number };

export type CompressState =
  | { status: 'idle' }
  | { status: 'ready'; input: PickedVideo }
  | { status: 'compressing'; input: PickedVideo; progress: number }
  | { status: 'done'; input: PickedVideo; output: CompressResult }
  /** Output wasn't smaller than the input — nothing worth keeping. */
  | { status: 'no-gain'; input: PickedVideo }
  | { status: 'error'; input: PickedVideo; message: string };

export function useVideoCompression(initialInput?: PickedVideo | null) {
  const [state, setState] = useState<CompressState>(() =>
    initialInput ? { status: 'ready', input: initialInput } : { status: 'idle' },
  );
  const job = useRef<CompressJob | null>(null);
  const outputUri = useRef<string | null>(null);

  const discardOutput = useCallback(() => {
    if (outputUri.current) deleteFile(outputUri.current);
    outputUri.current = null;
  }, []);

  // Files shared into the app arrive without duration/size; fill them in once.
  useEffect(() => {
    if (!initialInput || initialInput.durationMs > 0) return;
    let active = true;
    readVideoInfo(initialInput.uri).then((info) => {
      if (!active || !info) return;
      setState((s) =>
        'input' in s && s.input.uri === initialInput.uri
          ? { ...s, input: { ...s.input, ...info } }
          : s,
      );
    });
    return () => {
      active = false;
    };
  }, [initialInput]);

  // Cancel any running job and clean temp output when leaving the screen.
  useEffect(
    () => () => {
      job.current?.cancel();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      discardOutput();
    },
    [discardOutput],
  );

  const pick = useCallback(async () => {
    const input = await pickVideo();
    if (!input) return;
    discardOutput();
    setState({ status: 'ready', input });
  }, [discardOutput]);

  const start = useCallback(
    async (preset: Preset) => {
      if (state.status === 'idle' || state.status === 'compressing') return;
      const { input } = state;

      discardOutput();
      setState({ status: 'compressing', input, progress: 0 });
      await activateKeepAwakeAsync(KEEP_AWAKE_TAG);

      const current = compressVideo(input.uri, preset, (progress) =>
        setState((s) => (s.status === 'compressing' ? { ...s, progress } : s)),
      );
      job.current = current;

      try {
        const uri = await current.result;
        if (job.current !== current) return; // cancelled / superseded
        const size = fileSize(uri);
        if (input.size > 0 && size >= input.size) {
          deleteFile(uri);
          setState({ status: 'no-gain', input });
        } else {
          outputUri.current = uri;
          setState({ status: 'done', input, output: { uri, size } });
        }
      } catch (e) {
        if (job.current !== current) return;
        setState({
          status: 'error',
          input,
          message: e instanceof Error ? e.message : 'Compression failed',
        });
      } finally {
        if (job.current === current) job.current = null;
        deactivateKeepAwake(KEEP_AWAKE_TAG);
      }
    },
    [state, discardOutput],
  );

  const cancel = useCallback(() => {
    if (state.status !== 'compressing') return;
    job.current?.cancel();
    job.current = null;
    deactivateKeepAwake(KEEP_AWAKE_TAG);
    setState({ status: 'ready', input: state.input });
  }, [state]);

  const reset = useCallback(() => {
    job.current?.cancel();
    job.current = null;
    discardOutput();
    setState({ status: 'idle' });
  }, [discardOutput]);

  return { state, pick, start, cancel, reset };
}

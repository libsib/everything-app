import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';

import { deleteFile, pickVideo, pickVideoFile } from '@/core/media';

import { extractAudioFromVideo, type ExtractedAudio, type ExtractJob } from '../lib/engine';
import type { AudioFormat } from '../lib/formats';

const KEEP_AWAKE_TAG = 'audio-extract';

export type VideoInput = {
  uri: string;
  name: string;
  size: number;
  durationMs?: number;
  width?: number;
  height?: number;
};

export type ExtractState =
  | { status: 'idle' }
  | { status: 'ready'; input: VideoInput }
  | { status: 'extracting'; input: VideoInput; progress: number }
  | { status: 'done'; input: VideoInput; output: ExtractedAudio }
  | { status: 'error'; input: VideoInput; message: string };

export function useAudioExtraction(initialInput?: VideoInput | null) {
  const [state, setState] = useState<ExtractState>(() =>
    initialInput ? { status: 'ready', input: initialInput } : { status: 'idle' },
  );
  const job = useRef<ExtractJob | null>(null);
  const outputUri = useRef<string | null>(null);

  const discardOutput = useCallback(() => {
    if (outputUri.current) deleteFile(outputUri.current);
    outputUri.current = null;
  }, []);

  useEffect(
    () => () => {
      job.current?.cancel();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      discardOutput();
    },
    [discardOutput],
  );

  const setInput = useCallback(
    (input: VideoInput | null) => {
      if (!input) return;
      discardOutput();
      setState({ status: 'ready', input });
    },
    [discardOutput],
  );

  const pickFromGallery = useCallback(async () => {
    setInput(await pickVideo());
  }, [setInput]);

  const pickFromFiles = useCallback(async () => {
    setInput(await pickVideoFile());
  }, [setInput]);

  const resetResult = useCallback(() => {
    setState((s) =>
      s.status === 'done' || s.status === 'error' ? { status: 'ready', input: s.input } : s,
    );
  }, []);

  const start = useCallback(
    async (format: AudioFormat) => {
      if (state.status === 'idle' || state.status === 'extracting') return;
      const { input } = state;

      discardOutput();
      setState({ status: 'extracting', input, progress: 0 });
      await activateKeepAwakeAsync(KEEP_AWAKE_TAG);

      const current = extractAudioFromVideo(input.uri, input.name, format, (progress) =>
        setState((s) => (s.status === 'extracting' ? { ...s, progress } : s)),
      );
      job.current = current;

      try {
        const output = await current.result;
        if (job.current !== current) {
          deleteFile(output.file.uri);
          return;
        }
        outputUri.current = output.file.uri;
        setState({ status: 'done', input, output });
      } catch (e) {
        if (job.current !== current) return;
        setState({
          status: 'error',
          input,
          message: e instanceof Error ? e.message : 'Could not extract audio',
        });
      } finally {
        if (job.current === current) job.current = null;
        deactivateKeepAwake(KEEP_AWAKE_TAG);
      }
    },
    [state, discardOutput],
  );

  const cancel = useCallback(() => {
    if (state.status !== 'extracting') return;
    job.current?.cancel();
    job.current = null;
    deactivateKeepAwake(KEEP_AWAKE_TAG);
    setState({ status: 'ready', input: state.input });
  }, [state]);

  return { state, pickFromGallery, pickFromFiles, start, cancel, resetResult };
}

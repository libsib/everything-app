import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';

import { deleteFile, pickVideo, pickVideoFile } from '@/core/media';

import {
  loadTimelineThumbnails,
  trimVideoClip,
  type TrimJob,
  type TrimmedClip,
} from '../lib/engine';

const KEEP_AWAKE_TAG = 'video-trim';
export const MIN_CLIP_MS = 500;

export type VideoInput = {
  uri: string;
  name: string;
  size: number;
  durationMs?: number;
  width?: number;
  height?: number;
};

export type TrimState =
  | { status: 'idle' }
  | { status: 'ready'; input: VideoInput }
  | { status: 'trimming'; input: VideoInput; progress: number }
  | { status: 'done'; input: VideoInput; output: TrimmedClip }
  | { status: 'error'; input: VideoInput; message: string };

export function useVideoTrim(initialInput?: VideoInput | null) {
  const [state, setState] = useState<TrimState>(() =>
    initialInput ? { status: 'ready', input: initialInput } : { status: 'idle' },
  );
  const [durationMs, setDurationMs] = useState(0);
  const [startMs, setStartMs] = useState(0);
  const [endMs, setEndMs] = useState(0);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [includeAudio, setIncludeAudio] = useState(true);

  const job = useRef<TrimJob | null>(null);
  const outputUri = useRef<string | null>(null);
  const thumbUris = useRef<string[]>([]);
  const loadSeq = useRef(0);

  const loadThumbs = useCallback((uri: string) => {
    const seq = ++loadSeq.current;
    loadTimelineThumbnails(uri, 8, 160).then((uris) => {
      if (loadSeq.current !== seq) {
        for (const u of uris) deleteFile(u);
        return;
      }
      thumbUris.current = uris;
      setThumbs(uris);
    });
  }, []);

  useEffect(() => {
    if (initialInput) {
      loadThumbs(initialInput.uri);
    }
  }, [initialInput, loadThumbs]);

  const discardOutput = useCallback(() => {
    if (outputUri.current) deleteFile(outputUri.current);
    outputUri.current = null;
  }, []);

  const discardThumbs = useCallback(() => {
    for (const uri of thumbUris.current) deleteFile(uri);
    thumbUris.current = [];
  }, []);

  useEffect(
    () => () => {
      job.current?.cancel();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      discardOutput();
      discardThumbs();
    },
    [discardOutput, discardThumbs],
  );

  const selectInput = useCallback(
    (input: VideoInput | null) => {
      if (!input) return;
      discardOutput();
      discardThumbs();
      setThumbs([]);

      const initialDuration = Math.max(0, input.durationMs ?? 0);
      setDurationMs(initialDuration);
      setStartMs(0);
      setEndMs(initialDuration);
      setState({ status: 'ready', input });

      loadThumbs(input.uri);
    },
    [discardOutput, discardThumbs, loadThumbs],
  );

  const syncDuration = useCallback((nextDurationMs: number) => {
    if (!Number.isFinite(nextDurationMs) || nextDurationMs <= 0) return;
    setDurationMs((prev) => {
      if (prev > 0 && Math.abs(prev - nextDurationMs) < 50) return prev;
      return nextDurationMs;
    });
    setEndMs((prevEnd) => (prevEnd <= 0 || prevEnd > nextDurationMs ? nextDurationMs : prevEnd));
  }, []);

  const resetResult = useCallback(() => {
    setState((s) =>
      s.status === 'done' || s.status === 'error' ? { status: 'ready', input: s.input } : s,
    );
  }, []);

  const updateStart = useCallback(
    (nextMs: number) => {
      const maxStart = Math.max(0, endMs - MIN_CLIP_MS);
      setStartMs(Math.min(maxStart, Math.max(0, Math.round(nextMs))));
      resetResult();
    },
    [endMs, resetResult],
  );

  const updateEnd = useCallback(
    (nextMs: number) => {
      const minEnd = Math.min(durationMs, startMs + MIN_CLIP_MS);
      setEndMs(Math.max(minEnd, Math.min(durationMs, Math.round(nextMs))));
      resetResult();
    },
    [durationMs, startMs, resetResult],
  );

  const pickFromGallery = useCallback(async () => {
    selectInput(await pickVideo());
  }, [selectInput]);

  const pickFromFiles = useCallback(async () => {
    selectInput(await pickVideoFile());
  }, [selectInput]);

  const toggleAudio = useCallback(() => {
    setIncludeAudio((v) => !v);
    resetResult();
  }, [resetResult]);

  const start = useCallback(async () => {
    if (state.status === 'idle' || state.status === 'trimming') return;
    if (endMs <= startMs) return;
    const { input } = state;

    discardOutput();
    setState({ status: 'trimming', input, progress: 0 });
    await activateKeepAwakeAsync(KEEP_AWAKE_TAG);

    const current = trimVideoClip(
      input.uri,
      input.name,
      { startMs, endMs, includeAudio },
      (progress) => setState((s) => (s.status === 'trimming' ? { ...s, progress } : s)),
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
        message: e instanceof Error ? e.message : 'Could not trim this video',
      });
    } finally {
      if (job.current === current) job.current = null;
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    }
  }, [state, startMs, endMs, includeAudio, discardOutput]);

  const cancel = useCallback(() => {
    if (state.status !== 'trimming') return;
    job.current?.cancel();
    job.current = null;
    deactivateKeepAwake(KEEP_AWAKE_TAG);
    setState({ status: 'ready', input: state.input });
  }, [state]);

  return {
    state,
    durationMs,
    startMs,
    endMs,
    thumbs,
    includeAudio,
    syncDuration,
    updateStart,
    updateEnd,
    toggleAudio,
    pickFromGallery,
    pickFromFiles,
    start,
    cancel,
  };
}

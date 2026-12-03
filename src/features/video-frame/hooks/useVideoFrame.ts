import { useCallback, useEffect, useRef, useState } from 'react';

import { deleteFile, pickVideo, pickVideoFile } from '@/core/media';

import { grabFrame, type FrameFormat, type GrabbedFrame } from '../lib/engine';

export type VideoInput = {
  uri: string;
  name: string;
  size: number;
  durationMs?: number;
  width?: number;
  height?: number;
};

export function useVideoFrame(initialInput?: VideoInput | null) {
  const [input, setInput] = useState<VideoInput | null>(initialInput ?? null);
  const [durationMs, setDurationMs] = useState(Math.max(0, initialInput?.durationMs ?? 0));
  const [format, setFormat] = useState<FrameFormat>('jpeg');
  const [frames, setFrames] = useState<GrabbedFrame[]>([]);
  const [grabbing, setGrabbing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const frameUris = useRef<string[]>([]);
  const inputSeq = useRef(0);

  const discardFrames = useCallback(() => {
    for (const uri of frameUris.current) deleteFile(uri);
    frameUris.current = [];
  }, []);

  useEffect(() => () => discardFrames(), [discardFrames]);

  const selectInput = useCallback(
    (next: VideoInput | null) => {
      if (!next) return;
      inputSeq.current++;
      discardFrames();
      setFrames([]);
      setError(null);
      setGrabbing(false);
      setDurationMs(Math.max(0, next.durationMs ?? 0));
      setInput(next);
    },
    [discardFrames],
  );

  const syncDuration = useCallback((ms: number) => {
    if (Number.isFinite(ms) && ms > 0) setDurationMs(ms);
  }, []);

  const pickFromGallery = useCallback(async () => {
    selectInput(await pickVideo());
  }, [selectInput]);

  const pickFromFiles = useCallback(async () => {
    selectInput(await pickVideoFile());
  }, [selectInput]);

  const grab = useCallback(
    async (timeMs: number) => {
      if (!input || grabbing) return;
      const seq = inputSeq.current;
      setGrabbing(true);
      setError(null);
      try {
        const frame = await grabFrame(input.uri, input.name, timeMs, format);
        if (inputSeq.current !== seq) {
          deleteFile(frame.file.uri);
          return;
        }
        frameUris.current.push(frame.file.uri);
        setFrames((list) => [frame, ...list]);
      } catch (e) {
        if (inputSeq.current !== seq) return;
        setError(e instanceof Error ? e.message : 'Could not grab this frame');
      } finally {
        if (inputSeq.current === seq) setGrabbing(false);
      }
    },
    [input, grabbing, format],
  );

  const removeFrame = useCallback((uri: string) => {
    deleteFile(uri);
    frameUris.current = frameUris.current.filter((u) => u !== uri);
    setFrames((list) => list.filter((f) => f.file.uri !== uri));
  }, []);

  return {
    input,
    durationMs,
    format,
    setFormat,
    frames,
    grabbing,
    error,
    syncDuration,
    pickFromGallery,
    pickFromFiles,
    grab,
    removeFrame,
  };
}

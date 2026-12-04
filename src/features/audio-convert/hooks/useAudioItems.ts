import { useCallback, useEffect, useState } from 'react';

import type { PickedFile } from '@/core/media';

import { probeDurationMs } from '../lib/engine';

/** A picked audio file; durationMs is 0 until FFmpeg has read it. */
export type AudioItem = PickedFile & { durationMs: number };

export const toAudioItems = (files: readonly PickedFile[]): AudioItem[] =>
  files.map((f) => ({ ...f, durationMs: 0 }));

/** A list of audio files whose durations are filled in in the background. */
export function useAudioItems(initial: readonly AudioItem[], limit = Infinity) {
  const [items, setItems] = useState<AudioItem[]>(() => initial.slice(0, limit));

  const loadDurations = useCallback((added: readonly AudioItem[]) => {
    for (const item of added) {
      probeDurationMs(item.uri).then((durationMs) => {
        if (durationMs <= 0) return;
        setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, durationMs } : i)));
      });
    }
  }, []);

  useEffect(() => {
    loadDurations(initial);
    // Only the files shared in on open; later picks load their own durations.
  }, [initial, loadDurations]);

  /** Appends picked files, up to `limit` in total. */
  const add = (picked: readonly PickedFile[]) => {
    const added = toAudioItems(picked).slice(0, Math.max(0, limit - items.length));
    if (added.length === 0) return;
    setItems((prev) => [...prev, ...added].slice(0, limit));
    loadDurations(added);
  };

  return { items, setItems, add };
}

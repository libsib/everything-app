import { useCallback, useEffect, useRef, useState } from 'react';

import { newRecording, renamed, sortRecordings, type Recording } from './lib/recordings';
import { openRecordingStore, type RecordingStore } from './lib/store';
import type { Finished } from './useRecorder';

/** 'loading' until IndexedDB answers; 'memory' when it's unavailable (this tab only). */
export type Persistence = 'loading' | 'saved' | 'memory';

const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36)}`;

/**
 * The recordings list, kept in IndexedDB when possible. A failed write (e.g. storage full)
 * keeps the recording in the list for this tab and reports `storageError`.
 */
export function useRecordings() {
  const [list, setList] = useState<Recording[]>([]);
  const [persistence, setPersistence] = useState<Persistence>('loading');
  const [storageError, setStorageError] = useState<string | null>(null);
  const store = useRef<RecordingStore | null>(null);
  const listRef = useRef(list);
  useEffect(() => {
    listRef.current = list;
  }, [list]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const opened = await openRecordingStore();
      if (!active) return;
      store.current = opened;
      if (!opened) {
        setPersistence('memory');
        return;
      }
      try {
        const saved = await opened.list();
        if (!active) return;
        // Recordings made while the store was opening come first in the merge.
        setList((now) =>
          sortRecordings([...now, ...saved.filter((s) => !now.some((n) => n.id === s.id))]),
        );
        setPersistence('saved');
      } catch {
        if (active) setPersistence('memory');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const write = useCallback(async (fn: (s: RecordingStore) => Promise<void>) => {
    if (!store.current) return;
    try {
      await fn(store.current);
      setStorageError(null);
    } catch {
      setStorageError(
        'Couldn’t save to this browser’s storage (it may be full). Download recordings you want to keep.',
      );
    }
  }, []);

  const add = useCallback(
    (f: Finished) => {
      const item = newRecording(listRef.current, { id: newId(), ...f });
      setList((prev) => sortRecordings([item, ...prev]));
      void write((s) => s.put(item));
      return item;
    },
    [write],
  );

  /** Throws a user-facing message when the name is unusable. */
  const rename = useCallback(
    (id: string, name: string) => {
      const next = renamed(listRef.current, id, name);
      setList((prev) => prev.map((r) => (r.id === id ? next : r)));
      void write((s) => s.put(next));
    },
    [write],
  );

  const remove = useCallback(
    (id: string) => {
      setList((prev) => prev.filter((r) => r.id !== id));
      void write((s) => s.remove(id));
    },
    [write],
  );

  const clear = useCallback(() => {
    setList([]);
    void write((s) => s.clear());
  }, [write]);

  return { list, persistence, storageError, add, rename, remove, clear };
}

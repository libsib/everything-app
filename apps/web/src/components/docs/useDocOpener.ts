import type { FileKind } from '@everything/docs';
import { useCallback, useEffect, useRef, useState } from 'react';

import { kindIn, MAX_DOC_BYTES, TOO_LARGE_MESSAGE } from '../../lib/docs/files';
import {
  clearRecentDocs,
  getDocPosition,
  listRecentDocs,
  loadRecentFile,
  recentKey,
  rememberDoc,
  saveDocPosition,
  subscribeRecentDocs,
  type DocPosition,
  type RecentDoc,
} from '../../lib/recentDocs';

/** A file open in a viewer, with where the reader left it last time. */
export type OpenedDoc = { file: File; kind: FileKind; key: string; position?: DocPosition };

/** Waits this long after the last scroll before saving the position. */
const SAVE_DELAY_MS = 600;

/**
 * The open file of a viewer and its recent files: open a picked or recent file (restoring its
 * position), add it to the recents once it reads fine (`remember`), and save the position
 * while reading (`savePosition`, debounced; flushed when the file closes).
 */
export function useDocOpener(kinds: readonly FileKind[]) {
  // `kinds` must be a constant (module-level array), or the recents reload on every render.
  const [opened, setOpened] = useState<OpenedDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recents, setRecents] = useState<RecentDoc[]>([]);
  const pending = useRef<{ key: string; position: DocPosition } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const load = () =>
      void listRecentDocs(kinds).then((list) => {
        if (active) setRecents(list);
      });
    load();
    const unsubscribe = subscribeRecentDocs(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [kinds]);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const p = pending.current;
    pending.current = null;
    if (p) void saveDocPosition(p.key, p.position);
  }, []);

  useEffect(() => flush, [flush]);

  const open = useCallback(
    async (file: File) => {
      flush();
      setError(null);
      const kind = kindIn(file, kinds);
      if (!kind) {
        setError('This file type can’t be opened here.');
        return;
      }
      if (file.size > MAX_DOC_BYTES) {
        setError(TOO_LARGE_MESSAGE);
        return;
      }
      const key = recentKey(file);
      setOpened({ file, kind, key, position: await getDocPosition(key) });
    },
    [kinds, flush],
  );

  const openRecent = useCallback(
    async (entry: RecentDoc) => {
      const file = await loadRecentFile(entry);
      if (file) await open(file);
      else setError('This file is no longer stored. Pick it again.');
    },
    [open],
  );

  const close = useCallback(() => {
    flush();
    setOpened(null);
  }, [flush]);

  /** Call once the file has been read without errors. */
  const remember = useCallback(() => {
    if (opened) void rememberDoc(opened.file, opened.kind);
  }, [opened]);

  const savePosition = useCallback(
    (position: DocPosition) => {
      if (!opened) return;
      pending.current = { key: opened.key, position };
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [opened, flush],
  );

  const clearRecents = useCallback(() => void clearRecentDocs(kinds), [kinds]);

  return { opened, error, recents, open, openRecent, close, remember, savePosition, clearRecents };
}

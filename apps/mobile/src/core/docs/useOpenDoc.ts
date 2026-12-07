import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fileKindOf, type FileKind } from '@everything/docs';

import { parseSharedFiles } from '../media/sharedInput';
import { pickDoc } from './pick';
import {
  rememberDoc,
  savePosition,
  type DocFile,
  type ReadingPosition,
  type RecentDoc,
} from './recents';

const errorText = (e: unknown) =>
  e instanceof Error && e.message ? e.message : 'Could not open this file.';

const WRONG_KIND = 'This viewer can’t open that kind of file.';

/** The kind of a file if this viewer opens it. */
function kindIn(file: { name: string; mimeType?: string }, kinds: readonly FileKind[]) {
  const kind = fileKindOf(file.name, file.mimeType);
  return kind && kinds.includes(kind) ? kind : null;
}

/**
 * The file a viewer shows: from the `shared` route param (share sheet, "Open with"), the picker
 * or the recent list. Every opened file is recorded in recents; `save` stores the reading
 * position (debounced).
 */
export function useOpenDoc(kinds: readonly FileKind[]) {
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  // A shared file arrives with the screen (a new share pushes a new screen).
  const [incoming] = useState(() => parseSharedFiles(shared)[0] ?? null);
  const [current, setCurrent] = useState<RecentDoc | null>(null);
  const [error, setError] = useState<string | null>(() =>
    incoming && !kindIn(incoming, kinds) ? WRONG_KIND : null,
  );
  const [opening, setOpening] = useState(() => Boolean(incoming && kindIn(incoming, kinds)));
  const kindsKey = kinds.join(',');

  /** Records the file in recents, then shows it. State is only set once that settles. */
  const remember = useCallback(
    (file: DocFile, kind: FileKind) =>
      rememberDoc(file, kind).then(
        (entry) => {
          setCurrent(entry);
          setOpening(false);
        },
        (e) => {
          setError(errorText(e));
          setOpening(false);
        },
      ),
    [],
  );

  const open = useCallback(
    async (file: DocFile & { mimeType?: string }) => {
      const kind = kindIn(file, kindsKey.split(',') as FileKind[]);
      if (!kind) {
        setError(WRONG_KIND);
        return;
      }
      setError(null);
      setOpening(true);
      await remember(file, kind);
    },
    [kindsKey, remember],
  );

  useEffect(() => {
    const kind = incoming && kindIn(incoming, kindsKey.split(',') as FileKind[]);
    if (incoming && kind) void remember(incoming, kind);
  }, [incoming, kindsKey, remember]);

  const choose = useCallback(async () => {
    try {
      const picked = await pickDoc(kindsKey.split(',') as FileKind[]);
      if (picked) await open(picked);
    } catch (e) {
      setError(errorText(e));
    }
  }, [kindsKey, open]);

  // The last position is written shortly after scrolling stops, and right away on close.
  const pending = useRef<{ key: string; position: ReadingPosition } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current) void savePosition(pending.current.key, pending.current.position);
    pending.current = null;
  }, []);
  const key = current?.key;
  const save = useCallback(
    (position: ReadingPosition) => {
      if (!key) return;
      pending.current = { key, position };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 600);
    },
    [key, flush],
  );
  useEffect(() => flush, [key, flush]);

  const close = useCallback(() => setCurrent(null), []);

  return { current, error, setError, opening, open, choose, close, save };
}

import { useEffect, useState } from 'react';
import type { Doc, DocKind } from '@everything/docs';

import { loadDoc } from './load';
import type { RecentDoc } from './recents';

/**
 * Parses a file into a Doc; failures go to `onError` (e.g. back to the start screen). Key the
 * calling component by the file so a new file starts from null.
 */
export function useLoadedDoc(file: RecentDoc | null, onError: (message: string) => void) {
  const [doc, setDoc] = useState<Doc | null>(null);

  useEffect(() => {
    if (!file) return;
    let live = true;
    loadDoc(file.uri, file.kind as DocKind, file.name).then(
      (d) => live && setDoc(d),
      (e) => live && onError(e instanceof Error ? e.message : 'Could not open this file.'),
    );
    return () => {
      live = false;
    };
    // Reload only when the file changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file?.key]);

  return doc;
}

import { useCallback, useState } from 'react';

import type { Recording } from '../lib/catalog';
import { deleteRecording, loadRecordings, renameRecording } from '../lib/storage';

function safeLoad(): Recording[] {
  try {
    return loadRecordings();
  } catch {
    return [];
  }
}

/** The saved recordings (newest first) and the file operations on them. */
export function useRecordings() {
  const [recordings, setRecordings] = useState<Recording[]>(safeLoad);

  const refresh = useCallback(() => setRecordings(safeLoad()), []);

  const rename = useCallback(
    (item: Recording, newName: string) => {
      try {
        renameRecording(item.name, newName);
      } finally {
        refresh();
      }
    },
    [refresh],
  );

  const remove = useCallback(
    (item: Recording) => {
      try {
        deleteRecording(item.name);
      } finally {
        refresh();
      }
    },
    [refresh],
  );

  return { recordings, refresh, rename, remove };
}

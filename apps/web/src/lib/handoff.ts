/**
 * Hands picked files from one tool page to another in memory (the compress hub opens the
 * right compressor with the file already chosen, like the app's "share to" hand-off).
 * Nothing is stored: a page reload drops it.
 */
import { useEffect, useState } from 'react';

let pending: { toolId: string; files: File[] } | null = null;

/** Queue `files` for the tool page `toolId`, then navigate there. */
export function handOff(toolId: string, files: File[]): void {
  pending = { toolId, files };
}

/** Files handed to `toolId` (empty if none). Read once when the tool mounts. */
export function useHandoff(toolId: string): File[] {
  const [files] = useState(() => (pending?.toolId === toolId ? pending.files : []));
  useEffect(() => {
    if (pending?.toolId === toolId) pending = null;
  }, [toolId]);
  return files;
}

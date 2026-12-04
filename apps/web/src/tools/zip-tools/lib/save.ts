/** Saving extracted files: into a folder the user picks (Chromium), or as downloads. */
import { downloadBlob } from '../../../lib/files';
import type { ExtractedFile } from './jobs';

type DirHandle = {
  getDirectoryHandle: (name: string, o: { create: boolean }) => Promise<DirHandle>;
  getFileHandle: (
    name: string,
    o: { create: boolean },
  ) => Promise<{
    createWritable: () => Promise<{
      write: (b: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
};
type PickerWindow = { showDirectoryPicker?: (o?: { mode?: 'readwrite' }) => Promise<DirHandle> };

/** True when the browser can write a whole folder (Chrome, Edge on desktop). */
export function canPickFolder(): boolean {
  return typeof (globalThis as PickerWindow).showDirectoryPicker === 'function';
}

/**
 * Asks for a folder and writes every file into it, keeping the zip's sub-folders.
 * Paths were already made safe (no `..`, no absolute paths) by @everything/zip.
 * Returns false if the user cancelled the folder picker.
 */
export async function saveToFolder(files: readonly ExtractedFile[]): Promise<boolean> {
  const scope = globalThis as PickerWindow;
  if (!scope.showDirectoryPicker) throw new Error('This browser can’t save into a folder.');
  let root: DirHandle;
  try {
    root = await scope.showDirectoryPicker({ mode: 'readwrite' });
  } catch {
    return false;
  }
  for (const file of files) {
    const parts = file.path.split('/');
    let dir = root;
    for (const part of parts.slice(0, -1)) {
      dir = await dir.getDirectoryHandle(part, { create: true });
    }
    const handle = await dir.getFileHandle(parts[parts.length - 1], { create: true });
    const out = await handle.createWritable();
    await out.write(file.blob);
    await out.close();
  }
  return true;
}

/** Downloads each file in turn (the browser may ask to allow several downloads). */
export async function downloadEach(files: readonly ExtractedFile[]): Promise<void> {
  for (const [i, file] of files.entries()) {
    downloadBlob(file.blob, file.name);
    // A short gap so browsers don't drop downloads started in the same instant.
    if (i < files.length - 1) await new Promise((r) => setTimeout(r, 250));
  }
}

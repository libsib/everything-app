/**
 * The recordings list (pure, bun-tested): naming new recordings, renaming and ordering.
 * Names and rules are shared with the app (`@everything/media/audio/recording`).
 */
import {
  cleanBaseName,
  defaultRecordingName,
  stripExtension,
  uniqueFileName,
} from '@everything/media/audio/recording';

export type Recording = {
  id: string;
  /** File name with extension, e.g. "Recording 2026-12-05 09-30.webm". Unique in the list. */
  name: string;
  /** ".webm", ".m4a"… */
  ext: string;
  blob: Blob;
  durationMs: number;
  createdAt: number;
};

/** Newest first, like the app. */
export function sortRecordings(list: readonly Recording[]): Recording[] {
  return [...list].sort((a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name));
}

/** A finished recording, named after its start time ("Recording 2026-12-05 09-30.webm"). */
export function newRecording(
  existing: readonly Recording[],
  init: { id: string; blob: Blob; ext: string; durationMs: number; startedAt: Date },
): Recording {
  return {
    id: init.id,
    name: uniqueFileName(
      defaultRecordingName(init.startedAt),
      existing.map((r) => r.name),
      init.ext,
    ),
    ext: init.ext,
    blob: init.blob,
    durationMs: Math.max(0, Math.round(init.durationMs)),
    createdAt: init.startedAt.getTime(),
  };
}

/**
 * The recording renamed to `input` (cleaned, deduped against the others, same extension).
 * Throws "Enter a name" when nothing usable is left.
 */
export function renamed(list: readonly Recording[], id: string, input: string): Recording {
  const item = list.find((r) => r.id === id);
  if (!item) throw new Error('This recording no longer exists.');
  const base = cleanBaseName(input, item.ext);
  if (!base) throw new Error('Enter a name');
  const others = list.filter((r) => r.id !== id).map((r) => r.name);
  return { ...item, name: uniqueFileName(base, others, item.ext) };
}

/** The name shown in the list (no extension). */
export const displayName = (r: Pick<Recording, 'name'>) => stripExtension(r.name);

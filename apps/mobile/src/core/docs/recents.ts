/**
 * Recently opened documents, kept on the device only. Picked and incoming files are content
 * uris that can stop working, so each opened file is copied into a managed folder; a small JSON
 * index stores name, kind, size, last opened time and reading position. At most 10 files and
 * ~200 MB are kept, oldest evicted.
 */
import { Directory, File, Paths } from 'expo-file-system';
import type { FileKind } from '@everything/docs';

import { deleteFile } from '../media/files';

/** Where the reader was: PDF page, chapter + first visible block, or sheet tab. */
export type ReadingPosition = { page?: number; section?: number; block?: number; sheet?: number };

export type RecentDoc = {
  /** name + size: the same file opened again maps to the same entry. */
  key: string;
  name: string;
  kind: FileKind;
  size: number;
  /** The managed copy. */
  uri: string;
  openedAt: number;
  position?: ReadingPosition;
};

export type DocFile = { uri: string; name: string; size: number };

const MAX_FILES = 10;
const MAX_BYTES = 200 * 1024 * 1024;

export const recentKey = (name: string, size: number) => `${name}:${size}`;

function filesDir(): Directory {
  const dir = new Directory(Paths.document, 'recent-docs');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const indexFile = () => new File(Paths.document, 'recent-docs.json');

// Serialize index reads/writes so quick position updates never race.
let queue: Promise<unknown> = Promise.resolve();
function serialized<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
}

function exists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

async function readIndex(): Promise<RecentDoc[]> {
  try {
    const file = indexFile();
    if (!file.exists) return [];
    const parsed: unknown = JSON.parse(await file.text());
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is RecentDoc =>
        typeof e?.key === 'string' && typeof e?.uri === 'string' && exists(e.uri),
    );
  } catch {
    return [];
  }
}

async function writeIndex(entries: readonly RecentDoc[]): Promise<void> {
  try {
    await indexFile().write(JSON.stringify(entries));
  } catch {
    // Best-effort: recents are a convenience.
  }
}

/** Newest first, trimmed to the limits; evicted copies are deleted. */
function enforceLimits(entries: RecentDoc[]): RecentDoc[] {
  const sorted = [...entries].sort((a, b) => b.openedAt - a.openedAt);
  const kept: RecentDoc[] = [];
  let total = 0;
  for (const e of sorted) {
    if (kept.length < MAX_FILES && (kept.length === 0 || total + e.size <= MAX_BYTES)) {
      kept.push(e);
      total += e.size;
    } else {
      deleteFile(e.uri);
    }
  }
  return kept;
}

/** Recent documents of the given kinds, newest first. */
export function listRecents(kinds: readonly FileKind[]): Promise<RecentDoc[]> {
  return serialized(async () => (await readIndex()).filter((e) => kinds.includes(e.kind)));
}

/**
 * Records an opened file (copying it into the managed folder the first time) and returns its
 * entry, with any saved reading position. Files larger than the whole budget aren't kept, but
 * still get an entry-less result so callers can open them.
 */
export function rememberDoc(file: DocFile, kind: FileKind): Promise<RecentDoc> {
  return serialized(async () => {
    const entries = await readIndex();
    const key = recentKey(file.name, file.size);
    const found = entries.find((e) => e.key === key);
    const now = Date.now();
    if (found) {
      found.openedAt = now;
      await writeIndex(enforceLimits(entries));
      return found;
    }
    const entry: RecentDoc = {
      key,
      name: file.name,
      kind,
      size: file.size,
      uri: file.uri,
      openedAt: now,
    };
    if (file.size > MAX_BYTES) return entry;
    const safe = file.name.replace(/[^\w.\-() ]+/g, '_') || 'document';
    const dest = new File(filesDir(), `${now.toString(36)}-${safe}`);
    try {
      await new File(file.uri).copy(dest);
    } catch {
      return entry;
    }
    entry.uri = dest.uri;
    await writeIndex(enforceLimits([entry, ...entries]));
    return entry;
  });
}

/** Saves where the reader is in a recent file (no-op when it isn't in recents). */
export function savePosition(key: string, position: ReadingPosition): Promise<void> {
  return serialized(async () => {
    const entries = await readIndex();
    const found = entries.find((e) => e.key === key);
    if (!found) return;
    found.position = { ...found.position, ...position };
    await writeIndex(entries);
  });
}

/** Forgets the recent files of the given kinds and deletes their copies. */
export function clearRecents(kinds: readonly FileKind[]): Promise<void> {
  return serialized(async () => {
    const entries = await readIndex();
    for (const e of entries) if (kinds.includes(e.kind)) deleteFile(e.uri);
    await writeIndex(entries.filter((e) => !kinds.includes(e.kind)));
  });
}

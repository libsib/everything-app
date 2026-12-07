/**
 * Recently opened documents of the viewers (PDF, e-book, document, spreadsheet), kept in this
 * browser's IndexedDB so they reopen at the same place. Nothing here is ever sent anywhere;
 * "Clear recent" in each viewer removes its files.
 *
 * The file itself and its details live in two stores, so saving the reading position (often,
 * while scrolling) never rewrites the file.
 */
import type { FileKind } from '@everything/docs';

/** Where the reader was. Each viewer uses the fields it needs. */
export type DocPosition = {
  /** PDF page, 0-based. */
  page?: number;
  /** Chapter (section), 0-based. */
  section?: number;
  /** First block on screen in that section, 0-based. */
  block?: number;
  /** Spreadsheet tab, 0-based. */
  sheet?: number;
};

export type RecentDoc = {
  key: string;
  name: string;
  kind: FileKind;
  size: number;
  openedAt: number;
  position?: DocPosition;
};

export const MAX_RECENT_FILES = 10;
export const MAX_RECENT_BYTES = 200 * 1024 * 1024;

/** Files are recognised by name and size (a picked file has no stable path in the browser). */
export const recentKey = (file: { name: string; size: number }) => `${file.name}:${file.size}`;

/** Newest first; keeps at most `maxCount` files and `maxBytes` in total (oldest go first). */
export function pruneRecent(
  entries: readonly RecentDoc[],
  maxCount = MAX_RECENT_FILES,
  maxBytes = MAX_RECENT_BYTES,
): { kept: RecentDoc[]; removed: RecentDoc[] } {
  const sorted = [...entries].sort((a, b) => b.openedAt - a.openedAt);
  const kept: RecentDoc[] = [];
  const removed: RecentDoc[] = [];
  let bytes = 0;
  for (const e of sorted) {
    if (kept.length < maxCount && bytes + e.size <= maxBytes) {
      kept.push(e);
      bytes += e.size;
    } else {
      removed.push(e);
    }
  }
  return { kept, removed };
}

const DB_NAME = 'everything-web-docs';
const VERSION = 1;
const META = 'meta';
const FILES = 'files';
const EVENT = 'everything:recent-docs';

const done = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Storage failed'));
  });

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  dbPromise ??= (async () => {
    try {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES, { keyPath: 'key' });
      };
      return await done(req);
    } catch {
      dbPromise = null;
      return null;
    }
  })();
  return dbPromise;
}

/** Runs `fn` in one transaction and resolves once it has committed (or null without IDB). */
async function transact<T>(
  mode: IDBTransactionMode,
  fn: (meta: IDBObjectStore, files: IDBObjectStore) => Promise<T>,
): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    const tx = db.transaction([META, FILES], mode);
    const committed = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Storage failed'));
      tx.onabort = () => reject(tx.error ?? new Error('Storage failed'));
    });
    const [result] = await Promise.all([
      fn(tx.objectStore(META), tx.objectStore(FILES)),
      committed,
    ]);
    return result;
  } catch {
    // Quota exceeded or storage blocked: recents are a convenience, never an error.
    return null;
  }
}

const changed = () => window.dispatchEvent(new CustomEvent(EVENT));

export function subscribeRecentDocs(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

const isRecent = (v: unknown): v is RecentDoc => {
  const r = v as Partial<RecentDoc> | null;
  return (
    !!r &&
    typeof r.key === 'string' &&
    typeof r.name === 'string' &&
    typeof r.kind === 'string' &&
    typeof r.size === 'number' &&
    typeof r.openedAt === 'number'
  );
};

/** Recent files of these kinds, newest first. */
export async function listRecentDocs(kinds: readonly FileKind[]): Promise<RecentDoc[]> {
  const all = await transact('readonly', async (meta) => (await done(meta.getAll())) as unknown[]);
  return (all ?? [])
    .filter(isRecent)
    .filter((r) => kinds.includes(r.kind))
    .sort((a, b) => b.openedAt - a.openedAt);
}

/** The stored file, or null if it's gone. */
export async function loadRecentFile(entry: RecentDoc): Promise<File | null> {
  const row = await transact(
    'readonly',
    async (_, files) => (await done(files.get(entry.key))) as { blob?: unknown } | undefined,
  );
  const blob = row?.blob;
  return blob instanceof Blob ? new File([blob], entry.name, { type: blob.type }) : null;
}

/** Where the reader left this file last time, if it's in the recents. */
export async function getDocPosition(key: string): Promise<DocPosition | undefined> {
  const row = await transact('readonly', async (meta) => (await done(meta.get(key))) as unknown);
  return isRecent(row) ? row.position : undefined;
}

/**
 * Adds (or bumps) an opened file, keeping its saved position, and evicts the oldest files past
 * the limits. Files larger than the whole budget aren't kept.
 */
export async function rememberDoc(file: File, kind: FileKind): Promise<void> {
  if (file.size > MAX_RECENT_BYTES) return;
  const key = recentKey(file);
  await transact('readwrite', async (meta, files) => {
    const all = ((await done(meta.getAll())) as unknown[]).filter(isRecent);
    const old = all.find((r) => r.key === key);
    const entry: RecentDoc = {
      key,
      name: file.name,
      kind,
      size: file.size,
      openedAt: Date.now(),
      position: old?.position,
    };
    meta.put(entry);
    if (!old) files.put({ key, blob: file });
    const { removed } = pruneRecent([entry, ...all.filter((r) => r.key !== key)]);
    for (const r of removed) {
      meta.delete(r.key);
      files.delete(r.key);
    }
  });
  changed();
}

/** Saves the reading position of a file that's in the recents (ignored otherwise). */
export async function saveDocPosition(key: string, position: DocPosition): Promise<void> {
  await transact('readwrite', async (meta) => {
    const row = (await done(meta.get(key))) as unknown;
    if (isRecent(row)) meta.put({ ...row, position });
  });
}

/** Removes the recent files of these kinds. */
export async function clearRecentDocs(kinds: readonly FileKind[]): Promise<void> {
  await transact('readwrite', async (meta, files) => {
    const all = ((await done(meta.getAll())) as unknown[]).filter(isRecent);
    for (const r of all) {
      if (!kinds.includes(r.kind)) continue;
      meta.delete(r.key);
      files.delete(r.key);
    }
  });
  changed();
}

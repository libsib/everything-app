import {
  pruneOutputHistory,
  type OutputHistoryEntry,
  type OutputRetentionPolicy,
} from '@everything/shared';

const DB_NAME = 'everything-web-history';
const DB_VERSION = 1;
const STORE_NAME = 'outputs';
const HISTORY_EVENT = 'everything:web-history';

const WEB_RETENTION: OutputRetentionPolicy = {
  maxDays: 30,
  maxMb: 250,
};

export type WebHistoryEntry = OutputHistoryEntry & { blob: Blob };

let seq = 0;
function nextId(now: number): string {
  return `${now.toString(36)}-${(seq++).toString(36)}`;
}

export function toolIdFromWebPath(pathname: string): string {
  const match = /^\/tools\/([^/]+)/.exec(pathname);
  return match ? match[1] : 'unknown';
}

function emitHistoryChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(HISTORY_EVENT));
  }
}

export function subscribeWebHistory(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(HISTORY_EVENT, listener);
  return () => window.removeEventListener(HISTORY_EVENT, listener);
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readAllRecords(db: IDBDatabase): Promise<WebHistoryEntry[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const raw = Array.isArray(req.result) ? req.result : [];
        const valid = raw.filter(
          (r): r is WebHistoryEntry =>
            typeof r === 'object' &&
            r !== null &&
            typeof r.id === 'string' &&
            typeof r.name === 'string' &&
            typeof r.size === 'number' &&
            typeof r.createdAt === 'number' &&
            r.blob instanceof Blob,
        );
        resolve(valid.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function deleteIds(db: IDBDatabase, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return Promise.resolve();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const id of ids) store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function toMeta(entry: WebHistoryEntry): OutputHistoryEntry {
  return {
    id: entry.id,
    uri: entry.uri,
    name: entry.name,
    size: entry.size,
    mimeType: entry.mimeType,
    toolId: entry.toolId,
    createdAt: entry.createdAt,
  };
}

export async function loadWebOutputHistory(): Promise<WebHistoryEntry[]> {
  const db = await openDb();
  if (!db) return [];
  try {
    const all = await readAllRecords(db);
    const metaList = all.map(toMeta);
    const { kept, removed } = pruneOutputHistory(metaList, WEB_RETENTION);
    if (removed.length > 0) {
      await deleteIds(
        db,
        removed.map((r) => r.id),
      );
    }
    const keptIds = new Set(kept.map((k) => k.id));
    return all.filter((entry) => keptIds.has(entry.id));
  } finally {
    db.close();
  }
}

export async function recordWebOutput(input: {
  blob: Blob;
  name: string;
  toolId: string;
}): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const now = Date.now();
    const entry: WebHistoryEntry = {
      id: nextId(now),
      uri: `idb://${nextId(now)}`,
      name: input.name,
      size: input.blob.size,
      mimeType: input.blob.type || 'application/octet-stream',
      toolId: input.toolId || 'unknown',
      createdAt: now,
      blob: input.blob,
    };

    const existing = await readAllRecords(db);
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });

    const allMeta = [entry, ...existing].map(toMeta);
    const { removed } = pruneOutputHistory(allMeta, WEB_RETENTION, now);
    if (removed.length > 0) {
      await deleteIds(
        db,
        removed.map((r) => r.id),
      );
    }
    emitHistoryChanged();
  } finally {
    db.close();
  }
}

export async function deleteWebOutput(id: string): Promise<WebHistoryEntry[]> {
  const db = await openDb();
  if (!db) return [];
  try {
    await deleteIds(db, [id]);
    emitHistoryChanged();
    return loadWebOutputHistory();
  } finally {
    db.close();
  }
}

export async function clearWebOutputHistory(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    emitHistoryChanged();
  } finally {
    db.close();
  }
}

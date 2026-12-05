/**
 * Keeps voice recordings in this browser's IndexedDB, so they survive a reload (like the
 * app's recordings folder). Nothing here is ever sent anywhere; "Delete all" clears it.
 * When IndexedDB is unavailable (some private modes), `openRecordingStore` resolves null
 * and the tool keeps recordings in memory for this tab only.
 */
import type { Recording } from './recordings';

const DB_NAME = 'everything-voice-recorder';
const STORE = 'recordings';
const VERSION = 1;

export type RecordingStore = {
  list: () => Promise<Recording[]>;
  put: (r: Recording) => Promise<void>;
  remove: (id: string) => Promise<void>;
  clear: () => Promise<void>;
};

const done = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Storage failed'));
  });

const isRecording = (v: unknown): v is Recording => {
  const r = v as Partial<Recording> | null;
  return (
    !!r &&
    typeof r.id === 'string' &&
    typeof r.name === 'string' &&
    typeof r.ext === 'string' &&
    r.blob instanceof Blob &&
    typeof r.durationMs === 'number' &&
    typeof r.createdAt === 'number'
  );
};

export async function openRecordingStore(): Promise<RecordingStore | null> {
  if (typeof indexedDB === 'undefined') return null;
  let db: IDBDatabase;
  try {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    db = await done(req);
  } catch {
    return null;
  }

  const tx = async <T>(
    mode: IDBTransactionMode,
    fn: (s: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const t = db.transaction(STORE, mode);
    // Written data is only safe once the transaction commits, not when the request succeeds.
    const committed = new Promise<void>((resolve, reject) => {
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error ?? new Error('Storage failed'));
      t.onabort = () => reject(t.error ?? new Error('Storage failed'));
    });
    const [result] = await Promise.all([done(fn(t.objectStore(STORE))), committed]);
    return result;
  };

  return {
    list: async () => (await tx('readonly', (s) => s.getAll())).filter(isRecording),
    put: async (r) => {
      await tx('readwrite', (s) => s.put(r));
    },
    remove: async (id) => {
      await tx('readwrite', (s) => s.delete(id));
    },
    clear: async () => {
      await tx('readwrite', (s) => s.clear());
    },
  };
}

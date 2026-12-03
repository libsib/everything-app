/**
 * Pure bookkeeping for the recordings folder. Durations are kept in a small
 * JSON index because reading them back from the files is awkward.
 */

export type IndexEntry = { durationMs: number; createdAt: number };
/** Keyed by file name. */
export type RecordingIndex = Record<string, IndexEntry>;

export type StoredFile = { name: string; uri: string; size: number; modifiedAt: number };
export type Recording = StoredFile & { durationMs: number | null; createdAt: number };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Tolerant parse: anything malformed is dropped instead of throwing. */
export function parseIndex(text: string): RecordingIndex {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {};
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const index: RecordingIndex = {};
  for (const [name, entry] of Object.entries(raw as Record<string, unknown>)) {
    const e = entry as Partial<IndexEntry> | null;
    if (e && isNum(e.durationMs) && isNum(e.createdAt)) {
      index[name] = { durationMs: e.durationMs, createdAt: e.createdAt };
    }
  }
  return index;
}

/**
 * Joins files on disk with the index. Files without an entry still show (no
 * duration, dated by modification time); entries without a file are dropped.
 * Returns recordings newest first, plus the pruned index and whether it changed.
 */
export function reconcile(
  index: RecordingIndex,
  files: readonly StoredFile[],
): { recordings: Recording[]; index: RecordingIndex; changed: boolean } {
  const pruned: RecordingIndex = {};
  const recordings = files.map((f): Recording => {
    const entry = index[f.name];
    if (entry) pruned[f.name] = entry;
    return {
      ...f,
      durationMs: entry ? entry.durationMs : null,
      createdAt: entry ? entry.createdAt : f.modifiedAt,
    };
  });
  recordings.sort((a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name));
  const changed = Object.keys(pruned).length !== Object.keys(index).length;
  return { recordings, index: pruned, changed };
}

/** Recorder metering (dBFS, about -160..0) -> 0..1 for a level meter. */
export function meteringToLevel(db: number | undefined, floorDb = -60): number {
  if (db === undefined || !Number.isFinite(db)) return 0;
  return Math.min(1, Math.max(0, (db - floorDb) / -floorDb));
}

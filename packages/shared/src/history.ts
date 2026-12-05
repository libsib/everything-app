export type OutputHistoryEntry = {
  id: string;
  uri: string;
  name: string;
  size: number;
  mimeType: string;
  toolId: string;
  createdAt: number;
};

export type OutputRetentionPolicy = {
  /** Max age in days; 0 means keep forever. */
  maxDays: number;
  /** Max total size in MB; 0 means unlimited. */
  maxMb: number;
};

const DAY_MS = 86_400_000;
const MB_BYTES = 1024 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Parses persisted output history JSON into a validated, deduped, newest-first list. */
export function parseOutputHistory(raw: unknown): OutputHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const valid: OutputHistoryEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const { id, uri, name, size, mimeType, toolId, createdAt } = item;
    if (
      typeof id !== 'string' ||
      id.length === 0 ||
      typeof uri !== 'string' ||
      uri.length === 0 ||
      typeof name !== 'string' ||
      name.length === 0 ||
      typeof size !== 'number' ||
      !Number.isFinite(size) ||
      size < 0 ||
      typeof mimeType !== 'string' ||
      typeof toolId !== 'string' ||
      typeof createdAt !== 'number' ||
      !Number.isFinite(createdAt) ||
      createdAt < 0
    ) {
      continue;
    }
    valid.push({ id, uri, name, size, mimeType, toolId, createdAt });
  }

  valid.sort((a, b) => b.createdAt - a.createdAt);
  const deduped: OutputHistoryEntry[] = [];
  const seen = new Set<string>();
  for (const entry of valid) {
    if (seen.has(entry.uri)) continue;
    seen.add(entry.uri);
    deduped.push(entry);
  }
  return deduped;
}

/** Inserts or updates an output history entry by URI and keeps the list newest-first. */
export function upsertOutputHistory(
  entries: readonly OutputHistoryEntry[],
  entry: OutputHistoryEntry,
): OutputHistoryEntry[] {
  const next = [entry, ...entries.filter((e) => e.uri !== entry.uri && e.id !== entry.id)];
  next.sort((a, b) => b.createdAt - a.createdAt);
  return next;
}

/**
 * Applies age and storage-cap retention rules, returning kept entries (newest-first) and
 * removed entries so the caller can delete pruned files from disk.
 * Always keeps at least the newest single entry when only storage cap would evict it.
 */
export function pruneOutputHistory(
  entries: readonly OutputHistoryEntry[],
  policy: OutputRetentionPolicy,
  now = Date.now(),
): { kept: OutputHistoryEntry[]; removed: OutputHistoryEntry[] } {
  const sorted = [...entries].sort((a, b) => b.createdAt - a.createdAt);
  const maxAgeMs = policy.maxDays > 0 ? policy.maxDays * DAY_MS : 0;
  const maxBytes = policy.maxMb > 0 ? policy.maxMb * MB_BYTES : 0;

  const kept: OutputHistoryEntry[] = [];
  const removed: OutputHistoryEntry[] = [];
  let runningBytes = 0;

  for (const entry of sorted) {
    if (maxAgeMs > 0 && now - entry.createdAt > maxAgeMs) {
      removed.push(entry);
      continue;
    }
    if (maxBytes > 0 && kept.length > 0 && runningBytes + entry.size > maxBytes) {
      removed.push(entry);
      continue;
    }
    kept.push(entry);
    runningBytes += entry.size;
  }

  return { kept, removed };
}

/** Filters output history entries by file name, tool ID, or resolved tool title. */
export function filterOutputHistory(
  entries: readonly OutputHistoryEntry[],
  query: string,
  toolTitles?: Readonly<Record<string, string>>,
): OutputHistoryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...entries];
  return entries.filter((entry) => {
    if (entry.name.toLowerCase().includes(q)) return true;
    if (entry.toolId.toLowerCase().includes(q)) return true;
    const title = toolTitles?.[entry.toolId];
    return Boolean(title && title.toLowerCase().includes(q));
  });
}

/** Toggles an ID inside a preserved-order list (appending newly pinned IDs). */
export function togglePinnedId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/** Moves an ID to the front of a capped recents list (deduped). */
export function pushRecentId(ids: readonly string[], id: string, limit = 6): string[] {
  if (limit <= 0) return [];
  return [id, ...ids.filter((x) => x !== id)].slice(0, limit);
}

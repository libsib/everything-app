import { Directory, File, Paths } from 'expo-file-system';

import {
  parseOutputHistory,
  pruneOutputHistory,
  upsertOutputHistory,
  type OutputHistoryEntry,
  type OutputRetentionPolicy,
} from '@everything/shared';

import { loadAppPrefs } from '../prefs/store';
import { deleteFile } from './files';
import { copyToOutput, outputDirUri } from './output';

export type RecordOutputInput = {
  uri: string;
  name: string;
  size?: number;
  mimeType: string;
  toolId: string;
};

let seq = 0;

function nextHistoryId(now: number): string {
  return `${now.toString(36)}-${(seq++).toString(36)}`;
}

function historyIndexFile(): File {
  return new File(Paths.document, 'output-history.json');
}

// Serialize index reads/writes so multi-file outputs never race.
let queue: Promise<void> = Promise.resolve();

function serialized<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/** Extracts a tool ID from an Expo Router pathname (e.g. "/tools/pdf-compress" -> "pdf-compress"). */
export function toolIdFromPathname(pathname: string): string {
  const match = /^\/tools\/([^/]+)/.exec(pathname);
  return match ? match[1] : 'unknown';
}

function fileExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

function safeDeleteManagedFile(uri: string, managedPrefix: string): void {
  if (uri.startsWith(managedPrefix)) {
    deleteFile(uri);
  }
}

async function readIndexRaw(): Promise<OutputHistoryEntry[]> {
  try {
    const file = historyIndexFile();
    if (!file.exists) return [];
    return parseOutputHistory(JSON.parse(await file.text()));
  } catch {
    return [];
  }
}

async function writeIndex(entries: readonly OutputHistoryEntry[]): Promise<void> {
  try {
    await historyIndexFile().write(JSON.stringify(entries));
  } catch {
    // Best-effort persistence so tool screens remain responsive.
  }
}

async function resolvePolicy(override?: OutputRetentionPolicy): Promise<OutputRetentionPolicy> {
  if (override) return override;
  const prefs = await loadAppPrefs();
  return { maxDays: prefs.historyMaxDays, maxMb: prefs.historyMaxMb };
}

async function loadAndPruneInternal(
  policyOverride?: OutputRetentionPolicy,
): Promise<OutputHistoryEntry[]> {
  const raw = await readIndexRaw();
  const existing = raw.filter((e) => fileExists(e.uri));
  const policy = await resolvePolicy(policyOverride);
  const { kept, removed } = pruneOutputHistory(existing, policy);

  if (removed.length > 0) {
    const managedPrefix = outputDirUri();
    for (const entry of removed) {
      safeDeleteManagedFile(entry.uri, managedPrefix);
    }
  }

  if (existing.length !== raw.length || removed.length > 0) {
    await writeIndex(kept);
  }

  return kept;
}

/** Loads persisted output history, pruning missing files and applying retention policy. */
export function loadOutputHistory(
  policyOverride?: OutputRetentionPolicy,
): Promise<OutputHistoryEntry[]> {
  return serialized(() => loadAndPruneInternal(policyOverride));
}

/** Applies retention policy immediately and removes expired/over-cap files. */
export function applyHistoryRetention(
  policyOverride?: OutputRetentionPolicy,
): Promise<OutputHistoryEntry[]> {
  return serialized(() => loadAndPruneInternal(policyOverride));
}

/**
 * Records a generated output file in persistent history.
 * If the file lives outside the managed outputs directory (e.g. a compressor cache path),
 * copies it into `Paths.document/outputs` first so it survives cache & unmount cleanups.
 */
export function recordOutputHistory(input: RecordOutputInput): Promise<OutputHistoryEntry | null> {
  return serialized(async () => {
    let uri = input.uri;
    let name = input.name;
    let size = input.size ?? 0;

    try {
      const src = new File(uri);
      if (!src.exists) return null;
      if (size <= 0) size = src.size;

      const managedPrefix = outputDirUri();
      if (!uri.startsWith(managedPrefix)) {
        const copied = await copyToOutput(uri, name);
        uri = copied.uri;
        name = copied.name;
        size = copied.size;
      }
    } catch {
      return null;
    }

    const now = Date.now();
    const entry: OutputHistoryEntry = {
      id: nextHistoryId(now),
      uri,
      name,
      size: Math.max(0, size),
      mimeType: input.mimeType || 'application/octet-stream',
      toolId: input.toolId || 'unknown',
      createdAt: now,
    };

    const current = (await readIndexRaw()).filter((e) => fileExists(e.uri));
    const upserted = upsertOutputHistory(current, entry);
    const policy = await resolvePolicy();
    const { kept, removed } = pruneOutputHistory(upserted, policy, now);

    if (removed.length > 0) {
      const managedPrefix = outputDirUri();
      for (const old of removed) {
        safeDeleteManagedFile(old.uri, managedPrefix);
      }
    }

    await writeIndex(kept);
    return kept.find((e) => e.id === entry.id || e.uri === entry.uri) ?? null;
  });
}

/** Deletes a single output history entry and removes its file from disk. */
export function deleteOutputHistoryEntry(id: string): Promise<OutputHistoryEntry[]> {
  return serialized(async () => {
    const current = await readIndexRaw();
    const target = current.find((e) => e.id === id);
    if (target) {
      deleteFile(target.uri);
    }
    const next = current.filter((e) => e.id !== id && fileExists(e.uri));
    await writeIndex(next);
    return next;
  });
}

/** Deletes all output history entries, the index file, and managed output files. Returns bytes freed. */
export function clearOutputHistory(): Promise<number> {
  return serialized(async () => {
    const current = await readIndexRaw();
    let freed = 0;
    for (const entry of current) {
      freed += entry.size;
      deleteFile(entry.uri);
    }

    try {
      const dir = new Directory(Paths.document, 'outputs');
      if (dir.exists) {
        const dirSize = dir.size ?? 0;
        if (dirSize > freed) freed = dirSize;
        dir.delete();
      }
    } catch {
      // best-effort directory cleanup
    }

    try {
      const idx = historyIndexFile();
      if (idx.exists) idx.delete();
    } catch {
      await writeIndex([]);
    }

    return freed;
  });
}

/** Returns total count and bytes of active output history entries. */
export async function outputHistoryStats(
  policyOverride?: OutputRetentionPolicy,
): Promise<{ count: number; totalBytes: number }> {
  const entries = await loadOutputHistory(policyOverride);
  let totalBytes = 0;
  for (const e of entries) totalBytes += e.size;
  return { count: entries.length, totalBytes };
}

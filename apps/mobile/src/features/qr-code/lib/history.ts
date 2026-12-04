/** Scan history storage: a JSON file in the app's documents folder. Pure list logic is in @everything/qr. */
import { parseHistory, upsertHistoryEntry, type HistoryEntry, type ScanHit } from '@everything/qr';
import { File, Paths } from 'expo-file-system';

function historyFile(): File {
  return new File(Paths.document, 'qr-history.json');
}

// Serialize file operations so rapid scans and tab switches never race.
let queue: Promise<void> = Promise.resolve();

function serialized<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

async function readHistoryFile(): Promise<HistoryEntry[]> {
  try {
    const file = historyFile();
    if (!file.exists) return [];
    return parseHistory(JSON.parse(await file.text()));
  } catch {
    return [];
  }
}

async function writeHistoryFile(entries: readonly HistoryEntry[]): Promise<void> {
  try {
    await historyFile().write(JSON.stringify(entries));
  } catch {
    // Ignore storage write failures so scanning remains responsive.
  }
}

export function loadHistory(): Promise<HistoryEntry[]> {
  return serialized(readHistoryFile);
}

export function recordScan(hit: ScanHit): Promise<HistoryEntry[]> {
  return serialized(async () => {
    const current = await readHistoryFile();
    const next = upsertHistoryEntry(current, hit);
    await writeHistoryFile(next);
    return next;
  });
}

export function deleteHistoryEntry(id: string): Promise<HistoryEntry[]> {
  return serialized(async () => {
    const current = await readHistoryFile();
    const next = current.filter((e) => e.id !== id);
    await writeHistoryFile(next);
    return next;
  });
}

export function clearHistory(): Promise<void> {
  return serialized(async () => {
    const file = historyFile();
    try {
      if (file.exists) file.delete();
    } catch {
      await writeHistoryFile([]);
    }
  });
}

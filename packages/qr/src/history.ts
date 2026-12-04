/** Scan history data shapes and pure list logic. Storage lives in the app. */
import { barcodeLabel, parseScan } from './parse';

export const MAX_HISTORY_ITEMS = 200;

/** One decoded code: its barcode type (e.g. `qr`, `ean13`) and raw text. */
export type ScanHit = { type: string; data: string };

export type HistoryEntry = {
  id: string;
  data: string;
  type: string;
  scannedAt: number;
};

function createId(now: number): string {
  return `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Parses persisted JSON into a clean, deduped, newest-first list capped at 200 items. */
export function parseHistory(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const valid: HistoryEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const { id, data, type, scannedAt } = item;
    if (
      typeof id !== 'string' ||
      id.length === 0 ||
      typeof data !== 'string' ||
      typeof type !== 'string' ||
      typeof scannedAt !== 'number' ||
      !Number.isFinite(scannedAt)
    ) {
      continue;
    }
    valid.push({ id, data, type, scannedAt });
  }
  valid.sort((a, b) => b.scannedAt - a.scannedAt);
  const deduped: HistoryEntry[] = [];
  const seen = new Set<string>();
  for (const entry of valid) {
    const key = `${entry.type}\0${entry.data}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(entry);
    if (deduped.length >= MAX_HISTORY_ITEMS) break;
  }
  return deduped;
}

/** Inserts a scan at the top, moving any matching `(data, type)` entry to the front. */
export function upsertHistoryEntry(
  entries: readonly HistoryEntry[],
  hit: ScanHit,
  now = Date.now(),
): HistoryEntry[] {
  const existing = entries.find((e) => e.data === hit.data && e.type === hit.type);
  const nextEntry: HistoryEntry = existing
    ? { ...existing, scannedAt: now }
    : { id: createId(now), data: hit.data, type: hit.type, scannedAt: now };
  const rest = entries.filter((e) => !(e.data === hit.data && e.type === hit.type));
  return [nextEntry, ...rest].slice(0, MAX_HISTORY_ITEMS);
}

/** Filters history entries by raw payload, barcode type label, or parsed fields. */
export function filterHistory(entries: readonly HistoryEntry[], query: string): HistoryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...entries];
  return entries.filter((entry) => {
    if (entry.data.toLowerCase().includes(q)) return true;
    if (barcodeLabel(entry.type).toLowerCase().includes(q)) return true;
    const parsed = parseScan(entry.data);
    if (parsed.title.toLowerCase().includes(q)) return true;
    return parsed.fields.some((f) => f.value.toLowerCase().includes(q));
  });
}

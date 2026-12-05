export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** i;
  return `${value.toFixed(value >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Formats milliseconds with tenths of a second, e.g. "0:12.4". */
export function formatTimestamp(ms: number): string {
  const clamped = Math.max(0, Math.round(ms / 100) / 10);
  const m = Math.floor(clamped / 60);
  const s = (clamped % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

/**
 * Parses a time typed by the user into milliseconds: "75", "75.5", "1:15", "1:15.5" or
 * "1:01:15". Returns null when it isn't a valid, non-negative time.
 */
export function parseTimestamp(text: string): number | null {
  const parts = text.trim().replace(',', '.').split(':');
  if (parts.length > 3) return null;
  let sec = 0;
  for (let i = 0; i < parts.length; i++) {
    const last = i === parts.length - 1;
    if (!(last ? /^\d+(\.\d+)?$/ : /^\d+$/).test(parts[i])) return null;
    const n = Number(parts[i]);
    if (i > 0 && n >= 60) return null;
    sec = sec * 60 + n;
  }
  return Math.round(sec * 1000);
}

/** Percentage saved, e.g. 120MB -> 18MB = 85 */
export function percentSaved(before: number, after: number): number {
  if (before <= 0) return 0;
  return Math.round((1 - after / before) * 100);
}

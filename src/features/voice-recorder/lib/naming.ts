export const RECORDING_EXT = '.m4a';

const pad = (n: number) => n.toString().padStart(2, '0');

/** "Recording 2026-12-03 14-05" (local time). */
export function defaultRecordingName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `Recording ${day} ${pad(date.getHours())}-${pad(date.getMinutes())}`;
}

/** Makes a user-typed name safe as a file name (no extension). Empty if nothing usable is left. */
export function cleanBaseName(input: string): string {
  let name = input.trim();
  if (name.toLowerCase().endsWith(RECORDING_EXT)) name = name.slice(0, -RECORDING_EXT.length);
  return name
    .replace(/[\u0000-\u001f/\\:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .trim()
    .slice(0, 80)
    .trim();
}

/**
 * `base.m4a`, or `base (2).m4a`, `base (3).m4a`… if taken.
 * Compared case-insensitively since iOS file systems are.
 */
export function uniqueFileName(base: string, taken: Iterable<string>): string {
  const used = new Set(Array.from(taken, (n) => n.toLowerCase()));
  let candidate = `${base}${RECORDING_EXT}`;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) {
    candidate = `${base} (${i})${RECORDING_EXT}`;
  }
  return candidate;
}

/** "Recording 2026-12-03 14-05.m4a" -> "Recording 2026-12-03 14-05" */
export function stripExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

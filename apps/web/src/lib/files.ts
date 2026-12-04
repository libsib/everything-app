/**
 * Browser file helpers for tools. Nothing here uploads anything: files are read with
 * Blob APIs and results are handed back to the user as downloads.
 */
export { formatBytes } from '@everything/shared';

/**
 * Saves a Blob as a file: makes an object URL, clicks a temporary `<a download>`,
 * then revokes the URL so the memory can be freed.
 */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke on a later tick: some browsers start the download asynchronously.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * True when `file` matches an `<input accept>` string (".pdf,image/*,application/zip").
 * The picker applies `accept` itself, but drag and drop doesn't, so FileDrop checks this.
 * An empty `accept` matches everything.
 */
export function matchesAccept(file: { name: string; type: string }, accept?: string): boolean {
  const rules = (accept ?? '')
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith('.')) return name.endsWith(rule);
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

/** A stable key for a picked file (React lists, de-duplication). */
export function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

/** A copy of `list` with the item at `from` moved to `to` (for reorderable file lists). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

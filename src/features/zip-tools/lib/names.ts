/** Pure name helpers for zip entries and archives. No I/O. */

/** `files-2026-12-03.zip` */
export function defaultArchiveName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `files-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.zip`;
}

/** Turns user input into a safe `.zip` file name (no folders, never empty). */
export function toArchiveFileName(input: string): string {
  const clean = input
    .trim()
    .replace(/[/\\:*?"<>|]+/g, '_')
    .replace(/^\.+/, '');
  const base = clean.replace(/\.zip$/i, '') || defaultArchiveName().slice(0, -4);
  return `${base}.zip`;
}

function splitExt(name: string): [string, string] {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
}

/** Makes names unique case-insensitively: `a.jpg`, `a (1).jpg`, `a (2).jpg`. */
export function dedupeNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const name = raw.replace(/[/\\]+/g, '_').trim() || 'file';
    const [base, ext] = splitExt(name);
    let candidate = name;
    for (let i = 1; used.has(candidate.toLowerCase()); i++) candidate = `${base} (${i})${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

const PRECOMPRESSED = new Set(
  (
    'jpg jpeg png gif webp heic heif avif ' +
    'mp3 m4a aac ogg opus flac mp4 m4v mov mkv webm 3gp avi ' +
    'zip gz tgz bz2 xz 7z rar zst apk jar pdf docx xlsx pptx odt epub'
  ).split(' '),
);

/** Already-compressed formats gain nothing from deflate, so they're stored as-is. */
export function isPrecompressed(name: string): boolean {
  return PRECOMPRESSED.has(extensionOf(name));
}

/**
 * Normalises an entry path from a zip and rejects anything that could escape the
 * extraction folder (Zip Slip): absolute paths, drive letters, `..` segments.
 * Returns null when unsafe or empty.
 */
export function safeEntryPath(raw: string): string | null {
  const path = raw.replace(/\\/g, '/');
  if (path.startsWith('/') || /^[a-zA-Z]:/.test(path)) return null;
  const parts: string[] = [];
  for (const seg of path.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..' || seg.includes('\0')) return null;
    parts.push(seg);
  }
  return parts.length ? parts.join('/') : null;
}

/** macOS metadata that `zip`/`ditto` add and nobody wants to see. */
export function isJunkEntry(path: string): boolean {
  const name = path.slice(path.lastIndexOf('/') + 1);
  return path.startsWith('__MACOSX/') || name === '.DS_Store' || name.startsWith('._');
}

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  flac: 'audio/flac',
  pdf: 'application/pdf',
  zip: 'application/zip',
  json: 'application/json',
  xml: 'application/xml',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  html: 'text/html',
  htm: 'text/html',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  epub: 'application/epub+zip',
  apk: 'application/vnd.android.package-archive',
};

/** Best-guess MIME type from a file name, for sharing extracted files. */
export function mimeForName(name: string): string {
  return MIME_BY_EXT[extensionOf(name)] ?? 'application/octet-stream';
}

import { File } from 'expo-file-system';

/** Size in bytes of a local file uri (0 if missing/unreadable). */
export function fileSize(uri: string): number {
  return new File(uri).size;
}

/** Best-effort delete of a temp file; never throws. */
export function deleteFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // temp file cleanup is best-effort
  }
}

/** Normalises a plain path to a file:// uri. */
export function toFileUri(pathOrUri: string): string {
  return pathOrUri.startsWith('file://') || pathOrUri.includes('://')
    ? pathOrUri
    : `file://${pathOrUri}`;
}

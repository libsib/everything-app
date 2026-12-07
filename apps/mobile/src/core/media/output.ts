import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export type OutputFile = { uri: string; name: string; size: number };

export const VIDEO_MIME = 'video/mp4';

/** Persistent folder for generated files. Survives OS cache trims until auto-cleaned or deleted. */
function outputDir(): Directory {
  const dir = new Directory(Paths.document, 'outputs');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** URI of the managed persistent outputs directory. */
export function outputDirUri(): string {
  return outputDir().uri;
}

let seq = 0;

/** Builds a unique file handle inside the output cache directory. */
export function reserveOutputPath(name: string): { uri: string; name: string } {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  const unique = `${base}-${Date.now().toString(36)}-${(seq++).toString(36)}${ext}`;
  const file = new File(outputDir(), unique);
  return { uri: file.uri, name: unique };
}

/** Writes bytes to a new file in the output folder (name is made unique). */
export async function writeOutput(name: string, bytes: Uint8Array): Promise<OutputFile> {
  const target = reserveOutputPath(name);
  const file = new File(target.uri);
  await file.write(bytes);
  return { uri: file.uri, name: target.name, size: file.size };
}

/** Copies an existing local file into the output folder with a unique name. */
export async function copyToOutput(sourceUri: string, name: string): Promise<OutputFile> {
  const target = reserveOutputPath(name);
  const src = new File(sourceUri);
  const dest = new File(target.uri);
  await src.copy(dest);
  return { uri: dest.uri, name: target.name, size: dest.size };
}

/** "report.pdf" -> "report" */
export function baseName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

/**
 * Android: lets the user pick a folder and copies the file there.
 * Returns false if not supported (iOS — use the share sheet's "Save to Files").
 */
export async function saveToFolder(file: OutputFile, mimeType: string): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const dir = await Directory.pickDirectoryAsync();
  const target = dir.createFile(file.name, mimeType);
  await target.write(await new File(file.uri).bytes());
  return true;
}

// Includes 'shared', 'doc-scan', document images ('doc-res'), and any stale cache 'outputs' from earlier versions.
const TEMP_CACHE_DIRS = ['outputs', 'shared', 'doc-scan', 'doc-res'] as const;

/** Total size in bytes of temporary shared copies and scanner cache files on device. */
export function tempCacheBytes(): number {
  let total = 0;
  for (const name of TEMP_CACHE_DIRS) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) total += dir.size ?? 0;
    } catch {
      // ignore unreadable cache dir
    }
  }
  return total;
}

/** Deletes cached temporary outputs and shared file copies. Returns bytes freed. */
export function clearTempCache(): number {
  const before = tempCacheBytes();
  for (const name of TEMP_CACHE_DIRS) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) dir.delete();
    } catch {
      // cache cleanup is best-effort
    }
  }
  return before;
}

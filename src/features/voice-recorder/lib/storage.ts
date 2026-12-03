import { Directory, File, Paths } from 'expo-file-system';

import { parseIndex, reconcile, type Recording, type RecordingIndex } from './catalog';
import { cleanBaseName, defaultRecordingName, uniqueFileName } from './naming';

export const RECORDING_MIME = 'audio/mp4';

const INDEX_FILE = 'recordings.json';

/** Persistent folder (not cache) so the OS never clears recordings. */
function recordingsDir(): Directory {
  const dir = new Directory(Paths.document, 'recordings');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function readIndex(dir: Directory): RecordingIndex {
  const file = new File(dir, INDEX_FILE);
  try {
    return file.exists ? parseIndex(file.textSync()) : {};
  } catch {
    return {};
  }
}

function writeIndex(dir: Directory, index: RecordingIndex): void {
  const file = new File(dir, INDEX_FILE);
  if (!file.exists) file.create();
  file.writeSync(JSON.stringify(index));
}

function audioFiles(dir: Directory): File[] {
  return dir
    .list()
    .filter((e): e is File => e instanceof File)
    .filter((f) => f.name !== INDEX_FILE && !f.name.startsWith('.'));
}

/** All recordings, newest first. Prunes index entries whose file is gone. */
export function loadRecordings(): Recording[] {
  const dir = recordingsDir();
  const files = audioFiles(dir).map((f) => ({
    name: f.name,
    uri: f.uri,
    size: f.size ?? 0,
    modifiedAt: f.modificationTime ?? 0,
  }));
  const result = reconcile(readIndex(dir), files);
  if (result.changed) writeIndex(dir, result.index);
  return result.recordings;
}

/** Moves a finished temp recording into the recordings folder. Returns its file name. */
export async function saveRecording(
  tempUri: string,
  durationMs: number,
  startedAt: Date,
): Promise<string> {
  const dir = recordingsDir();
  const name = uniqueFileName(
    defaultRecordingName(startedAt),
    audioFiles(dir).map((f) => f.name),
  );
  await new File(tempUri).move(new File(dir, name));
  const index = readIndex(dir);
  index[name] = { durationMs: Math.max(0, Math.round(durationMs)), createdAt: startedAt.getTime() };
  writeIndex(dir, index);
  return name;
}

/** Renames a recording; returns the new file name (deduped), or the old one if unchanged. */
export function renameRecording(name: string, newBaseName: string): string {
  const base = cleanBaseName(newBaseName);
  if (!base) throw new Error('Enter a name');
  const dir = recordingsDir();
  const others = audioFiles(dir)
    .map((f) => f.name)
    .filter((n) => n !== name);
  const next = uniqueFileName(base, others);
  if (next === name) return name;

  new File(dir, name).rename(next);
  const index = readIndex(dir);
  if (index[name]) {
    index[next] = index[name];
    delete index[name];
    writeIndex(dir, index);
  }
  return next;
}

export function deleteRecording(name: string): void {
  const dir = recordingsDir();
  const file = new File(dir, name);
  if (file.exists) file.delete();
  const index = readIndex(dir);
  if (index[name]) {
    delete index[name];
    writeIndex(dir, index);
  }
}

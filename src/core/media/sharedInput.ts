import { Directory, File, Paths } from 'expo-file-system';

import type { PickedVideo } from './pick';
import type { PickedFile, PickedImage } from './pickFiles';

export type SharedFileItem = {
  id: string;
  uri: string;
  name: string;
  size: number;
  mimeType?: string;
};

let seq = 0;

function sharedDir(): Directory {
  const dir = new Directory(Paths.cache, 'shared');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/**
 * Copies a file from expo-sharing's transient cache into our own cache folder
 * before `clearSharedPayloads()` deletes the original copy.
 */
export async function persistSharedFile(
  sourceUri: string,
  name: string,
  mimeType?: string,
): Promise<SharedFileItem> {
  const cleanName = name.replace(/[^\w.\-() ]+/g, '_') || 'shared-file';
  const dot = cleanName.lastIndexOf('.');
  const base = dot > 0 ? cleanName.slice(0, dot) : cleanName;
  const ext = dot > 0 ? cleanName.slice(dot) : '';
  const unique = `${base}-${Date.now().toString(36)}-${(seq++).toString(36)}${ext}`;

  const src = new File(sourceUri);
  const dest = new File(sharedDir(), unique);
  await src.copy(dest);

  return {
    id: `sh-${Date.now().toString(36)}-${seq}`,
    uri: dest.uri,
    name: cleanName,
    size: dest.size,
    mimeType,
  };
}

export function parseSharedFiles(raw?: string): SharedFileItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toPickedFiles(items: readonly SharedFileItem[]): PickedFile[] {
  return items.map((item) => ({
    id: item.id,
    uri: item.uri,
    name: item.name,
    size: item.size,
  }));
}

export function toPickedImages(items: readonly SharedFileItem[]): PickedImage[] {
  return items.map((item) => ({
    id: item.id,
    uri: item.uri,
    name: item.name,
    size: item.size,
    width: 0,
    height: 0,
    mimeType: item.mimeType ?? 'image/jpeg',
  }));
}

export function toPickedVideo(item: SharedFileItem): PickedVideo {
  return {
    uri: item.uri,
    name: item.name,
    size: item.size,
    durationMs: 0,
    width: 0,
    height: 0,
  };
}

import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import type { SharedFileItem } from '@/core/media';

import type { Clip } from './clips';

let seq = 0;
const nextId = () => `vm-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Pick videos from the gallery in the order the user tapped them. Returns [] if canceled. */
export async function pickClipsFromGallery(limit: number): Promise<Clip[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    allowsMultipleSelection: true,
    orderedSelection: true,
    selectionLimit: limit,
    // iOS: hand us the original file instead of re-encoding it first.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
    shouldDownloadFromNetwork: true,
  });
  if (result.canceled) return [];
  return result.assets.slice(0, limit).map((a, i) => ({
    id: nextId(),
    uri: a.uri,
    name: a.fileName ?? `video-${i + 1}.mp4`,
    size: a.fileSize ?? 0,
    durationMs: a.duration ?? 0,
    width: a.width,
    height: a.height,
    hasAudio: null,
  }));
}

/** Pick video files from the system file browser. Returns [] if canceled. */
export async function pickClipFiles(limit: number): Promise<Clip[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'video/*',
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (result.canceled) return [];
  return result.assets.slice(0, limit).map((a) => ({
    id: nextId(),
    uri: a.uri,
    name: a.name,
    size: a.size ?? 0,
    durationMs: 0,
    width: 0,
    height: 0,
    hasAudio: null,
  }));
}

export function sharedToClips(items: readonly SharedFileItem[], limit: number): Clip[] {
  return items.slice(0, limit).map((item) => ({
    id: item.id,
    uri: item.uri,
    name: item.name,
    size: item.size,
    durationMs: 0,
    width: 0,
    height: 0,
    hasAudio: null,
  }));
}

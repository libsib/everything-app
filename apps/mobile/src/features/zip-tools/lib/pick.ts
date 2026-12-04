import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import { fileSize, type PickedAnyFile } from '@/core/media';

let seq = 0;
const nextId = () => `zip-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Pick one or more files of any type. Returns [] if canceled. */
export async function pickFilesForZip(): Promise<PickedAnyFile[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (result.canceled) return [];
  return result.assets.map((a) => ({
    id: nextId(),
    uri: a.uri,
    name: a.name,
    size: a.size ?? fileSize(a.uri),
    mimeType: a.mimeType,
  }));
}

/** Pick photos and videos from the gallery, original files. Returns [] if canceled. */
export async function pickMediaForZip(): Promise<PickedAnyFile[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    allowsMultipleSelection: true,
    selectionLimit: 0,
    quality: 1,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
  });
  if (result.canceled) return [];
  return result.assets.map((a, i) => ({
    id: nextId(),
    uri: a.uri,
    name:
      a.fileName ??
      `${a.type === 'video' ? 'video' : 'photo'}-${i + 1}.${a.type === 'video' ? 'mp4' : 'jpg'}`,
    size: a.fileSize ?? fileSize(a.uri),
    mimeType: a.mimeType,
  }));
}

/** Pick a single .zip file. Returns null if canceled. */
export async function pickZip(): Promise<PickedAnyFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const a = result.assets[0];
  return {
    id: nextId(),
    uri: a.uri,
    name: a.name,
    size: a.size ?? fileSize(a.uri),
    mimeType: a.mimeType,
  };
}

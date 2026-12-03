import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

/** `id` is unique per pick, so the same file can be added twice. */
export type PickedFile = { id: string; uri: string; name: string; size: number };

let seq = 0;
const nextId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}`;

export type PickedImage = PickedFile & { width: number; height: number; mimeType: string };

/** Pick one or more PDFs. Returns [] if the user cancels. */
export async function pickPdfs({ multiple }: { multiple: boolean }): Promise<PickedFile[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    multiple,
    copyToCacheDirectory: true,
  });
  if (result.canceled) return [];
  return result.assets.map((a) => ({ id: nextId(), uri: a.uri, name: a.name, size: a.size ?? 0 }));
}

/** Pick a single video file from the system file browser. Returns null if canceled. */
export async function pickVideoFile(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'video/*',
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const a = result.assets[0];
  return { id: nextId(), uri: a.uri, name: a.name, size: a.size ?? 0 };
}

/** Pick a single audio file from the system file browser. Returns null if canceled. */
export async function pickAudioFile(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'audio/*',
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const a = result.assets[0];
  return { id: nextId(), uri: a.uri, name: a.name, size: a.size ?? 0 };
}

/** Pick images from the gallery, in the order the user selected them. */
export async function pickImages(): Promise<PickedImage[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    orderedSelection: true,
    selectionLimit: 0,
    quality: 1,
  });
  if (result.canceled) return [];
  return result.assets.map((a, i) => ({
    id: nextId(),
    uri: a.uri,
    name: a.fileName ?? `image-${i + 1}`,
    size: a.fileSize ?? 0,
    width: a.width,
    height: a.height,
    mimeType: a.mimeType ?? 'image/jpeg',
  }));
}

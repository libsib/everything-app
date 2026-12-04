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

/** Pick one or more audio files from the system file browser. Returns [] if canceled. */
export async function pickAudioFiles(): Promise<PickedFile[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'audio/*',
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (result.canceled) return [];
  return result.assets.map((a) => ({ id: nextId(), uri: a.uri, name: a.name, size: a.size ?? 0 }));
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

export type PickedAnyFile = PickedFile & { mimeType?: string };

/** Pick a single file of any type from the system file browser. Returns null if canceled. */
export async function pickAnyFile(): Promise<PickedAnyFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const a = result.assets[0];
  return { id: nextId(), uri: a.uri, name: a.name, size: a.size ?? 0, mimeType: a.mimeType };
}

/** Pick a single photo or video from the gallery. Returns null if canceled. */
export async function pickPhotoOrVideo(): Promise<PickedAnyFile | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    allowsMultipleSelection: false,
    quality: 1,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const a = result.assets[0];
  const fallbackMime = a.type === 'video' ? 'video/mp4' : 'image/jpeg';
  return {
    id: nextId(),
    uri: a.uri,
    name: a.fileName ?? (a.type === 'video' ? 'video.mp4' : 'photo.jpg'),
    size: a.fileSize ?? 0,
    mimeType: a.mimeType ?? fallbackMime,
  };
}

function toPickedImage(a: ImagePicker.ImagePickerAsset, fallbackName: string): PickedImage {
  return {
    id: nextId(),
    uri: a.uri,
    name: a.fileName ?? fallbackName,
    size: a.fileSize ?? 0,
    width: a.width,
    height: a.height,
    mimeType: a.mimeType ?? 'image/jpeg',
  };
}

/** Pick a single image from the gallery. Returns null if canceled. */
export async function pickImage(): Promise<PickedImage | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    quality: 1,
  });
  if (result.canceled || result.assets.length === 0) return null;
  return toPickedImage(result.assets[0], 'image.jpg');
}

/**
 * Take a photo with the system camera app. Returns null if canceled.
 * Throws if camera permission is denied.
 */
export async function takePhoto(): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Camera access is off. Allow it in Settings to take a photo.');
  }
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled || result.assets.length === 0) return null;
  return toPickedImage(result.assets[0], 'photo.jpg');
}

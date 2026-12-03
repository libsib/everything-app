import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';

/** Saves a local video to the gallery. Returns false if permission was denied. */
export async function saveVideoToGallery(uri: string): Promise<boolean> {
  const { status } = await requestPermissionsAsync(true, ['video']);
  if (status !== 'granted') return false;
  await Asset.create(uri);
  return true;
}

/** Saves a local image to the gallery. Returns false if permission was denied. */
export async function saveImageToGallery(uri: string): Promise<boolean> {
  const { status } = await requestPermissionsAsync(true, ['photo']);
  if (status !== 'granted') return false;
  await Asset.create(uri);
  return true;
}

export async function shareFile(uri: string, mimeType: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device');
  }
  await Sharing.shareAsync(uri, { mimeType });
}

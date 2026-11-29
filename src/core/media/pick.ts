import * as ImagePicker from 'expo-image-picker';

export type PickedVideo = {
  uri: string;
  name: string;
  size: number;
  durationMs: number;
  width: number;
  height: number;
};

/** Opens the gallery for a single video. Returns null if the user cancels. */
export async function pickVideo(): Promise<PickedVideo | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    allowsMultipleSelection: false,
    allowsEditing: false,
    // iOS: hand us the original file instead of re-encoding it first.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
    shouldDownloadFromNetwork: true,
  });
  if (result.canceled || result.assets.length === 0) return null;

  const a = result.assets[0];
  return {
    uri: a.uri,
    name: a.fileName ?? 'video',
    size: a.fileSize ?? 0,
    durationMs: a.duration ?? 0,
    width: a.width,
    height: a.height,
  };
}

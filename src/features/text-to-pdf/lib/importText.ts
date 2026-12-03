import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

/** Plenty for long notes; beyond this the text box gets sluggish. */
const MAX_TEXT_BYTES = 1024 * 1024;

/** Pick a .txt file and read it. Returns null if the user cancels. */
export async function pickTextFile(): Promise<{ name: string; text: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'text/plain',
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  const file = new File(asset.uri);
  if ((asset.size ?? file.size) > MAX_TEXT_BYTES) {
    throw new Error('This file is too large. Pick a text file under 1 MB.');
  }
  return { name: asset.name, text: await file.text() };
}

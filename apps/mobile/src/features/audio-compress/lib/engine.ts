/**
 * The ONLY file in this feature that talks to react-native-compressor Audio.
 */
import { Audio } from 'react-native-compressor';

import {
  baseName,
  copyToOutput,
  deleteFile,
  toFileUri,
  type OutputFile,
  type PickedFile,
} from '@/core/media';
import type { AudioPreset } from '@everything/media/audio/compress';

export type AudioCompressResult = {
  output: OutputFile | null;
  mimeType: string;
};

export async function compressAudio(
  file: PickedFile,
  preset: AudioPreset,
): Promise<AudioCompressResult> {
  const rawOut = await Audio.compress(file.uri, {
    quality: preset.quality,
    bitrate: preset.bitrate,
  });
  const outUri = toFileUri(rawOut);
  const extMatch = /\.([a-z0-9]+)$/i.exec(outUri);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'm4a';
  const mimeType = ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4';

  try {
    const output = await copyToOutput(outUri, `${baseName(file.name)}-compressed.${ext}`);
    if (file.size > 0 && output.size >= file.size) {
      deleteFile(output.uri);
      return { output: null, mimeType };
    }
    return { output, mimeType };
  } finally {
    deleteFile(outUri);
  }
}

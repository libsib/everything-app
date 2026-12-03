/**
 * The ONLY file in src/ that talks to the local ocr Expo module (ML Kit, Android).
 */
import { Platform } from 'react-native';

import Ocr, { type OcrResult, type OcrScript } from '../../../../modules/ocr';

export type { OcrBlock, OcrResult, OcrScript } from '../../../../modules/ocr';

export const OCR_SUPPORTED = Platform.OS === 'android';

export async function recognizeText(uri: string, script: OcrScript): Promise<OcrResult> {
  if (!Ocr) {
    throw new Error(
      OCR_SUPPORTED
        ? 'Image to text needs an updated app build.'
        : 'Image to text is only available on Android for now.',
    );
  }
  return Ocr.recognizeAsync(uri, script);
}

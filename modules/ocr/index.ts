import { NativeModule, requireOptionalNativeModule } from 'expo';

export type OcrScript = 'latin' | 'devanagari';

export type OcrFrame = { x: number; y: number; width: number; height: number };

export type OcrBlock = { text: string; lines: string[]; frame: OcrFrame | null };

export type OcrResult = { text: string; blocks: OcrBlock[]; width: number; height: number };

declare class OcrNativeModule extends NativeModule {
  recognizeAsync(uri: string, script: OcrScript): Promise<OcrResult>;
}

/** null on iOS / builds without the module. */
export default requireOptionalNativeModule<OcrNativeModule>('Ocr');

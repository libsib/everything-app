import { scanFromURLAsync, type BarcodeType } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { copyToOutput, deleteFile, toFileUri, type OutputFile } from '@/core/media';
import type { ScanHit } from '@everything/qr';

export const BARCODE_TYPES: BarcodeType[] = [
  'qr',
  'ean13',
  'ean8',
  'upc_a',
  'upc_e',
  'code128',
  'code39',
  'pdf417',
  'aztec',
  'datamatrix',
];

export type { ScanHit } from '@everything/qr';

export type QrViewRef = ComponentRef<typeof View>;

/**
 * Lets the user pick a gallery image and decodes the first code in it.
 * Returns `undefined` if the picker was cancelled, `null` if nothing was found.
 */
export async function scanImageFromGallery(): Promise<ScanHit | null | undefined> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    quality: 1,
  });
  if (result.canceled || result.assets.length === 0) return undefined;
  const hits = await scanFromURLAsync(result.assets[0].uri, BARCODE_TYPES);
  const first = hits[0];
  return first ? { type: first.type, data: first.data } : null;
}

/** Captures the rendered QR view as a PNG in the app's output folder. */
export async function exportQrPng(view: RefObject<QrViewRef | null>): Promise<OutputFile> {
  const tmp = toFileUri(await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' }));
  try {
    return await copyToOutput(tmp, 'qr-code.png');
  } finally {
    deleteFile(tmp);
  }
}

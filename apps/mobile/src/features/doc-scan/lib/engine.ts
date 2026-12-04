/**
 * The only file that touches the native document scanner
 * (Android: Google ML Kit Document Scanner, iOS: VisionKit).
 * Both show their own full-screen UI with edge detection, crop and multi-page capture.
 */
import { Directory, File, Paths } from 'expo-file-system';
import DocumentScanner, {
  ResponseType,
  ScanDocumentResponseStatus,
} from 'react-native-document-scanner-plugin';

import { toFileUri } from '@/core/media';

export type ScannedPage = { id: string; uri: string };

let seq = 0;

/** Our own copy folder: the scanner may reuse or clear its output folder on the next scan. */
function scanDir(): Directory {
  const dir = new Directory(Paths.cache, 'doc-scan');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Opens the scanner. Resolves with the scanned pages (JPEG), or [] if the user cancelled. */
export async function scanPages(): Promise<ScannedPage[]> {
  const res = await DocumentScanner.scanDocument({
    croppedImageQuality: 100,
    responseType: ResponseType.ImageFilePath,
  });
  if (res.status === ScanDocumentResponseStatus.Cancel) return [];

  const dir = scanDir();
  return (res.scannedImages ?? []).map((path) => {
    const id = `${Date.now().toString(36)}-${(seq++).toString(36)}`;
    const dest = new File(dir, `page-${id}.jpg`);
    new File(toFileUri(path)).copy(dest);
    return { id, uri: dest.uri };
  });
}

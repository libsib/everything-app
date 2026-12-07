import * as DocumentPicker from 'expo-document-picker';
import { DOC_MIME_TYPES, fileKindOf, type FileKind } from '@everything/docs';

import type { DocFile } from './recents';

export type PickedDoc = DocFile & { kind: FileKind };

/**
 * Picks one file of the given kinds. Android often labels .md, .epub and .cbz files as
 * "application/octet-stream", so that is allowed too and the kind is checked by name after.
 * Returns null when cancelled; throws with a friendly message for a file of another kind.
 */
export async function pickDoc(kinds: readonly FileKind[]): Promise<PickedDoc | null> {
  const types = [...new Set(kinds.flatMap((k) => DOC_MIME_TYPES[k]))];
  const result = await DocumentPicker.getDocumentAsync({
    type: [...types, 'application/octet-stream'],
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const a = result.assets[0];
  const kind = fileKindOf(a.name, a.mimeType ?? '');
  if (!kind || !kinds.includes(kind)) throw new Error('This tool can’t open that kind of file.');
  return { uri: a.uri, name: a.name, size: a.size ?? 0, kind };
}

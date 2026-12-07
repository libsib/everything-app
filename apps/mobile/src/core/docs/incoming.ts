/** Files opened from other apps ("Open with Everything"): content:// or file:// uris. */
import { File } from 'expo-file-system';
import { DOC_EXTENSIONS, fileKindOf, type FileKind } from '@everything/docs';

import { persistSharedFile, type SharedFileItem } from '../media/sharedInput';

/** The viewer route for each kind of file. */
export const VIEWER_FOR_KIND = {
  pdf: '/tools/pdf-viewer',
  epub: '/tools/ebook-reader',
  cbz: '/tools/ebook-reader',
  docx: '/tools/doc-viewer',
  markdown: '/tools/doc-viewer',
  html: '/tools/doc-viewer',
  text: '/tools/doc-viewer',
  sheet: '/tools/sheet-viewer',
} as const satisfies Record<FileKind, string>;

/**
 * A readable name for a uri. Many content uris end in an id ("msf:1234"), some in a path
 * ("primary:Download/book.epub"); when the last segment has no known extension, one is added
 * from the mime type so the kind survives.
 */
function displayName(uri: string, mime: string): string {
  let last = uri.split('/').pop() ?? '';
  try {
    last = decodeURIComponent(last);
  } catch {
    // keep the raw segment
  }
  last = last.split(/[/:]/).pop() || 'document';
  if (fileKindOf(last)) return last;
  const kind = fileKindOf('', mime);
  return kind ? `${last}${DOC_EXTENSIONS[kind][0]}` : last;
}

/** Copies an incoming file into the app cache and works out what it is. */
export async function receiveFile(
  uri: string,
): Promise<{ kind: FileKind | null; item: SharedFileItem }> {
  const source = new File(uri);
  let mime = '';
  try {
    mime = source.type ?? '';
  } catch {
    // some providers don't report a type
  }
  const name = displayName(uri, mime);
  const item = await persistSharedFile(uri, name, mime || undefined);
  return { kind: fileKindOf(item.name, mime), item };
}

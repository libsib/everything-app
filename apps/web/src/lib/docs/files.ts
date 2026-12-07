/**
 * Page-safe helpers for the document tools (no parsers here, so tool chunks stay small; the
 * readers and PDF writers run in the workers next to this file).
 */
import { DOC_EXTENSIONS, fileKindOf, type FileKind } from '@everything/docs';

/** Bigger files would likely run the tab out of memory while they are unpacked. */
export const MAX_DOC_BYTES = 300 * 1024 * 1024;

export const TOO_LARGE_MESSAGE = 'This file is too large to open here (the limit is 300 MB).';

/** An `<input accept>` for these kinds, e.g. ".epub,.cbz". */
export const acceptFor = (kinds: readonly FileKind[]) =>
  kinds.flatMap((k) => DOC_EXTENSIONS[k]).join(',');

/** The file's kind if it's one of `kinds`, else null. */
export function kindIn(file: File, kinds: readonly FileKind[]): FileKind | null {
  const kind = fileKindOf(file.name, file.type);
  return kind && kinds.includes(kind) ? kind : null;
}

export const KIND_LABEL: Record<FileKind, string> = {
  epub: 'EPUB',
  docx: 'Word',
  markdown: 'Markdown',
  html: 'HTML',
  text: 'Text',
  cbz: 'Comic',
  sheet: 'Spreadsheet',
  pdf: 'PDF',
};

export const KIND_ICON: Record<FileKind, string> = {
  epub: 'book-open-page-variant-outline',
  docx: 'file-word-outline',
  markdown: 'language-markdown-outline',
  html: 'file-document-outline',
  text: 'file-document-outline',
  cbz: 'book-open-variant',
  sheet: 'table-large',
  pdf: 'file-pdf-box',
};

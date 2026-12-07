/** Picking the right reader for a file by its name (and first bytes). */
import { readDocx } from './docx';
import { readEpub } from './epub';
import { DocError, type Doc, type DocKind } from './model';
import { decodeText, readCbz, readHtml, readMarkdown, readText } from './simple';

export type SheetKind = 'sheet';
export type FileKind = DocKind | SheetKind | 'pdf';

const EXT: Record<string, FileKind> = {
  epub: 'epub',
  docx: 'docx',
  md: 'markdown',
  markdown: 'markdown',
  mdown: 'markdown',
  html: 'html',
  htm: 'html',
  xhtml: 'html',
  txt: 'text',
  text: 'text',
  log: 'text',
  cbz: 'cbz',
  xlsx: 'sheet',
  xlsm: 'sheet',
  xls: 'sheet',
  ods: 'sheet',
  csv: 'sheet',
  tsv: 'sheet',
  pdf: 'pdf',
};

/** File extensions each reader opens, for file pickers. */
export const DOC_EXTENSIONS: Record<FileKind, readonly string[]> = {
  epub: ['.epub'],
  docx: ['.docx'],
  markdown: ['.md', '.markdown'],
  html: ['.html', '.htm'],
  text: ['.txt'],
  cbz: ['.cbz'],
  sheet: ['.xlsx', '.xls', '.ods', '.csv', '.tsv'],
  pdf: ['.pdf'],
};

/** Mime types for the same kinds (Android pickers and "Open with" filter by these). */
export const DOC_MIME_TYPES: Record<FileKind, readonly string[]> = {
  epub: ['application/epub+zip'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  markdown: ['text/markdown', 'text/x-markdown'],
  html: ['text/html'],
  text: ['text/plain'],
  cbz: ['application/vnd.comicbook+zip', 'application/x-cbz'],
  sheet: [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/vnd.oasis.opendocument.spreadsheet',
    'text/csv',
    'text/comma-separated-values',
    'text/tab-separated-values',
  ],
  pdf: ['application/pdf'],
};

/** The kind of file from its name, then its mime type; null when we can't open it. */
export function fileKindOf(name: string, mime = ''): FileKind | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (EXT[ext]) return EXT[ext];
  const m = mime.toLowerCase();
  for (const [kind, types] of Object.entries(DOC_MIME_TYPES)) {
    if (types.includes(m)) return kind as FileKind;
  }
  return null;
}

/** File name without its extension, for titles and output names. */
export function baseNameOf(name: string): string {
  const slash = name.split(/[\\/]/).pop() ?? name;
  const dot = slash.lastIndexOf('.');
  return (dot > 0 ? slash.slice(0, dot) : slash) || 'document';
}

/** Reads any document kind (not spreadsheets or PDFs) into a Doc. */
export function readDocument(bytes: Uint8Array, kind: DocKind, name = ''): Doc {
  const title = baseNameOf(name);
  switch (kind) {
    case 'epub':
      return readEpub(bytes);
    case 'docx':
      return readDocx(bytes, title);
    case 'markdown':
      return readMarkdown(decodeText(bytes), title);
    case 'html':
      return readHtml(decodeText(bytes), title);
    case 'text':
      return readText(decodeText(bytes), title);
    case 'cbz':
      return readCbz(bytes, title);
    default:
      throw new DocError('This file type isn’t supported.');
  }
}

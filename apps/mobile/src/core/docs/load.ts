import { File } from 'expo-file-system';
import { readDocument, type Doc, type DocKind } from '@everything/docs';
import { readWorkbook, type Workbook } from '@everything/docs/sheets';

/**
 * Lets React paint (spinners, progress) before or between long synchronous steps: parsing and
 * PDF layout run in JS on the UI thread here.
 */
export const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 16));

/** Reads and parses a document file. Throws DocError with a friendly message. */
export async function loadDoc(uri: string, kind: DocKind, name: string): Promise<Doc> {
  const bytes = await new File(uri).bytes();
  await yieldToUi();
  return readDocument(bytes, kind, name);
}

/** Reads and parses a spreadsheet file. Throws DocError with a friendly message. */
export async function loadWorkbook(uri: string): Promise<Workbook> {
  const bytes = await new File(uri).bytes();
  await yieldToUi();
  return readWorkbook(bytes);
}

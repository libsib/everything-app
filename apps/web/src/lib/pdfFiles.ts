/**
 * Small, dependency-free helpers the PDF tools share on the page (no pdf-lib here, so the
 * tool chunks stay small; the heavy code lives in each tool's worker).
 */

/** The PDF needs a password (or the one given was wrong): the page shows a prompt. */
export type PdfLocked = { kind: 'locked'; wrongPassword: boolean };

export const isLocked = (v: unknown): v is PdfLocked =>
  typeof v === 'object' && v !== null && (v as { kind?: unknown }).kind === 'locked';

export const PDF_ACCEPT = '.pdf,application/pdf';

/** "report.final.pdf" → "report.final". Names without an extension are kept. */
export function baseName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

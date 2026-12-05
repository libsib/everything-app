/**
 * Small, dependency-free helpers the PDF tools share on the page and in workers (no pdf-lib
 * here, so the tool chunks stay small; the heavy code lives in each tool's worker).
 */
import type { NeedsPassword } from './pdf';

/** True for a job result that asks for a password (see `NeedsPassword` in `./pdf`). */
export const needsPassword = (v: unknown): v is NeedsPassword =>
  typeof v === 'object' && v !== null && (v as { kind?: unknown }).kind === 'needs-password';

export const PDF_ACCEPT = '.pdf,application/pdf';

/** "report.final.pdf" → "report.final". Names without an extension are kept. */
export function baseName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

/** "1 page", "3 pages". */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

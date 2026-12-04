/** "report.pdf" → "report". Falls back to "document" for an empty name. */
export function pdfBaseName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const base = (dot > 0 ? fileName.slice(0, dot) : fileName).trim();
  return base || 'document';
}

/**
 * The name of a tool's output for `fileName`: "report.pdf" + "rotated" → "report-rotated.pdf".
 * PDF tools name their results this way.
 */
export function pdfOutputName(fileName: string, suffix: string, extension = 'pdf'): string {
  return `${pdfBaseName(fileName)}-${suffix}.${extension}`;
}

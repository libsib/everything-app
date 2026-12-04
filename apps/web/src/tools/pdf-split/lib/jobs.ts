/** The Split PDF job (extract, remove, or one file per page). Tests call it directly. */
import {
  copyPagesToNewPdf,
  pdfBaseName,
  pdfOutputName,
  splitEachPage,
  splitIndices,
  type SplitMode,
} from '@everything/pdf';
import { buildStoredZip, ZIP_MIME } from '@everything/zip';

import {
  orNeedsPassword,
  pdfBlob,
  readPdf,
  savePdfOutput,
  type PdfInput,
  type PdfJobResult,
  type PdfProgress,
} from '../../../lib/pdf';

export type SplitJob = {
  input: PdfInput;
  mode: SplitMode;
  /** Selected 0-based pages (for `keep` / `remove`). */
  selected: number[];
};

export function runSplitJob(
  job: SplitJob,
  onProgress: (p: PdfProgress) => void = () => {},
): Promise<PdfJobResult> {
  return orNeedsPassword(async () => {
    const src = await readPdf(job.input);
    const base = pdfBaseName(job.input.name);

    if (job.mode === 'each') {
      const all = src.getPageIndices();
      if (all.length === 1) {
        const only = await savePdfOutput(await copyPagesToNewPdf(src, all), `${base}-page-1.pdf`);
        onProgress(1);
        return { kind: 'files', files: [only] };
      }
      const entries = await splitEachPage(src, base, (f) => onProgress(f * 0.95));
      // Every page as its own download, plus all of them in one stored (fast) zip.
      const zip = buildStoredZip(entries);
      onProgress(1);
      return {
        kind: 'files',
        files: entries.map((e) => ({ name: e.name, blob: pdfBlob(e.bytes) })),
        zip: {
          name: pdfOutputName(job.input.name, 'pages', 'zip'),
          blob: new Blob([zip as Uint8Array<ArrayBuffer>], { type: ZIP_MIME }),
        },
      };
    }

    const indices = splitIndices(src, job.mode, new Set(job.selected));
    const out = await savePdfOutput(
      await copyPagesToNewPdf(src, indices),
      pdfOutputName(job.input.name, job.mode === 'keep' ? 'extract' : 'edited'),
    );
    onProgress(1);
    return { kind: 'files', files: [out] };
  });
}

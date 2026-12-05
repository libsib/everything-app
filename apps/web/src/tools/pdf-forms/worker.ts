/// Reads a PDF's form fields (`inspectForm`) and saves a filled copy (`fillForm`).
import {
  fillForm,
  inspectForm,
  savePdfBytes,
  type FormFieldValues,
  type InspectedPdfForm,
} from '@everything/pdf';

import { openPdf, pdfBlob, type NeedsPassword } from '../../lib/pdf';
import { needsPassword } from '../../lib/pdfFiles';
import { serveWorkerJob } from '../../lib/workerJob';

export type FormsJob =
  | { kind: 'inspect'; file: File; password?: string }
  | {
      kind: 'fill';
      file: File;
      password?: string;
      values: FormFieldValues;
      initialValues: FormFieldValues;
      flatten: boolean;
    };

export type FormsResult =
  | NeedsPassword
  | { kind: 'form'; form: InspectedPdfForm }
  | { kind: 'filled'; blob: Blob; flattened: boolean };

serveWorkerJob<FormsJob, FormsResult>(async (job) => {
  const doc = await openPdf(job.file, job.password);
  if (needsPassword(doc)) return doc;
  if (job.kind === 'inspect') return { kind: 'form', form: inspectForm(doc) };
  fillForm(doc, job.values, job.initialValues, { flatten: job.flatten });
  return { kind: 'filled', blob: pdfBlob(await savePdfBytes(doc)), flattened: job.flatten };
});

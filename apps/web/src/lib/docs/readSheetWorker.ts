/// Reads a spreadsheet (xlsx, xls, ods, csv, tsv) into grids of text, off the page's thread.
import { readWorkbook, type Workbook } from '@everything/docs/sheets';

import { serveWorkerJob } from '../workerJob';
import { docErrorMessage, fileBytes, READ_FAILED } from './errors';

export type ReadSheetJob = { file: File };

serveWorkerJob<ReadSheetJob, Workbook>(async ({ file }) => {
  try {
    return readWorkbook(await fileBytes(file));
  } catch (e) {
    throw new Error(docErrorMessage(e, READ_FAILED));
  }
});

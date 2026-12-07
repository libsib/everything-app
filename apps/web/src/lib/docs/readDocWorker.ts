/// Reads an EPUB, Word, Markdown, HTML, text or comic file into a Doc, off the page's thread.
import { readDocument, type Doc, type DocKind } from '@everything/docs';

import { serveWorkerJob } from '../workerJob';
import { docErrorMessage, fileBytes, READ_FAILED } from './errors';

export type ReadDocJob = { file: File; kind: DocKind };

serveWorkerJob<ReadDocJob, Doc>(async ({ file, kind }) => {
  try {
    return readDocument(await fileBytes(file), kind, file.name);
  } catch (e) {
    throw new Error(docErrorMessage(e, READ_FAILED));
  }
});

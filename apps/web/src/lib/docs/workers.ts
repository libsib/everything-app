/**
 * The document workers, shared by the viewers and converters. Each `new URL(...)` must stay
 * literal so Vite bundles the worker.
 */
export type { ReadDocJob } from './readDocWorker';
export type { ReadSheetJob } from './readSheetWorker';
export type { DocPdfJob, DocPdfProgress, DocPdfResult } from './docPdfWorker';

export const createReadDocWorker = () =>
  new Worker(new URL('./readDocWorker.ts', import.meta.url), { type: 'module', name: 'doc-read' });

export const createReadSheetWorker = () =>
  new Worker(new URL('./readSheetWorker.ts', import.meta.url), {
    type: 'module',
    name: 'sheet-read',
  });

export const createDocPdfWorker = () =>
  new Worker(new URL('./docPdfWorker.ts', import.meta.url), { type: 'module', name: 'doc-pdf' });

/**
 * Shared UI for the PDF tools: page previews with pdf.js (lazy, cached thumbnails), the
 * password prompt, progress and result cards. Import from here:
 *
 *   import { PageGrid, PasswordPrompt, usePdfPreview } from '../../components/pdf';
 *
 * `usePdfPreview(file)` opens a picked File with pdf.js (asking for a password if needed);
 * `<PageGrid doc count … />` shows its pages, each rendered only when scrolled into view.
 * pdf.js and its worker are set up once, in `pdfjs.ts`.
 */
export { BlobImage } from './BlobImage';
export { JobProgress } from './JobProgress';
export { LargePdfNote } from './LargePdfNote';
export { PageGrid } from './PageGrid';
export { PageThumb } from './PageThumb';
export { PasswordPrompt } from './PasswordPrompt';
export { DownloadCard, PdfResult } from './PdfResult';
export { PreviewStatus } from './PreviewStatus';
export {
  cachedThumbnail,
  closePreview,
  openPreview,
  pageSize,
  PreviewPasswordError,
  renderPageImage,
  renderThumbnail,
  THUMB_WIDTH,
  type PageImageOptions,
  type PageSize,
  type PdfPreviewDoc,
} from './pdfjs';
export { usePageImage, usePreviewDoc, type OpenedPdf, type PageImage } from './usePageImage';
export { usePdfPreview } from './usePdfPreview';

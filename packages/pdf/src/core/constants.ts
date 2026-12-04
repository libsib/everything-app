/**
 * Plain constants, in a module without pdf-lib, so a page (e.g. the website's main thread)
 * can import them without bundling the PDF library.
 */

/** pdf-lib keeps the whole file in JS memory; above this we warn the user. */
export const LARGE_PDF_BYTES = 150 * 1024 * 1024;

export const PDF_MIME = 'application/pdf';

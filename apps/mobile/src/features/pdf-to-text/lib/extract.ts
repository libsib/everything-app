import { Platform } from 'react-native';
import { extractPageTextLayer } from '@everything/pdf/text';

import { deleteFile } from '@/core/media';
import { loadPdf, renderPdfPage, type PDFDocument } from '@/core/pdf';

import Ocr, { type OcrScript } from '../../../../modules/ocr';

export type { OcrScript } from '../../../../modules/ocr';

export type ExtractMode = 'auto' | 'ocr';

export type ExtractProgress = {
  /** 1-based page number currently being processed. */
  page: number;
  totalPages: number;
  phase: 'reading' | 'ocr';
};

export type ExtractResult = {
  text: string;
  pageCount: number;
  textPages: number;
  ocrPages: number;
  emptyPages: number;
  ocrUnavailablePages: number;
  cancelled: boolean;
};

export type ExtractOptions = {
  mode: ExtractMode;
  script: OcrScript;
  /** Optional pre-loaded document so callers don't re-parse the PDF twice. */
  doc?: PDFDocument;
  signal?: AbortSignal;
  onProgress?: (progress: ExtractProgress) => void;
};

export const OCR_SUPPORTED = Platform.OS === 'android';

const OCR_RENDER_OPTIONS = { quality: 92, maxWidth: 1600 } as const;

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function assertOcrReady() {
  if (!OCR_SUPPORTED) {
    throw new Error('OCR is only available on Android for now.');
  }
  if (!Ocr) {
    throw new Error('OCR needs an updated app build.');
  }
}

async function ocrPage(uri: string, pageIndex: number, script: OcrScript, signal?: AbortSignal) {
  assertOcrReady();
  const rendered = await renderPdfPage(uri, pageIndex, OCR_RENDER_OPTIONS);
  try {
    if (signal?.aborted) return null;
    const result = await Ocr!.recognizeAsync(rendered.uri, script);
    if (signal?.aborted) return null;
    return result.text.trim();
  } finally {
    deleteFile(rendered.uri);
  }
}

/**
 * Extracts text from every page of a PDF:
 * - In `'auto'` mode, reads each page's PDF text layer first and falls back on Android to
 *   rendering + ML Kit OCR when a page has no extractable text.
 * - In `'ocr'` mode, renders and OCRs every page.
 */
export async function extractPdfText(
  uri: string,
  { mode, script, doc: preloadedDoc, signal, onProgress }: ExtractOptions,
): Promise<ExtractResult> {
  if (mode === 'ocr') assertOcrReady();

  const doc = preloadedDoc ?? (await loadPdf(uri));
  const pageCount = doc.getPageCount();
  const pageTexts: string[] = [];

  let textPages = 0;
  let ocrPages = 0;
  let emptyPages = 0;
  let ocrUnavailablePages = 0;
  let cancelled = false;

  for (let i = 0; i < pageCount; i++) {
    if (signal?.aborted) {
      cancelled = true;
      break;
    }

    if (mode === 'ocr') {
      onProgress?.({ page: i + 1, totalPages: pageCount, phase: 'ocr' });
      const ocrText = await ocrPage(uri, i, script, signal);
      if (ocrText === null || signal?.aborted) {
        cancelled = true;
        break;
      }
      if (ocrText.length > 0) {
        pageTexts.push(ocrText);
        ocrPages++;
      } else {
        emptyPages++;
      }
      continue;
    }

    onProgress?.({ page: i + 1, totalPages: pageCount, phase: 'reading' });
    const layerText = extractPageTextLayer(doc.getPage(i));

    if (layerText.length > 0) {
      pageTexts.push(layerText);
      textPages++;
      await yieldToUi();
      continue;
    }

    if (OCR_SUPPORTED && Ocr) {
      onProgress?.({ page: i + 1, totalPages: pageCount, phase: 'ocr' });
      const ocrText = await ocrPage(uri, i, script, signal);
      if (ocrText === null || signal?.aborted) {
        cancelled = true;
        break;
      }
      if (ocrText.length > 0) {
        pageTexts.push(ocrText);
        ocrPages++;
      } else {
        emptyPages++;
      }
    } else {
      ocrUnavailablePages++;
      emptyPages++;
      await yieldToUi();
    }
  }

  return {
    text: pageTexts.join('\n\n'),
    pageCount,
    textPages,
    ocrPages,
    emptyPages,
    ocrUnavailablePages,
    cancelled,
  };
}

export function wordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

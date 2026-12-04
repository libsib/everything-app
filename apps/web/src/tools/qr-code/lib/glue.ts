/**
 * Pure glue for the web QR tool (no DOM), checked by test/qr-code.check.ts.
 * Payloads, matrices, parsing and history rules come from @everything/qr.
 */
import { parseHistory, type HistoryEntry, type QrMatrix } from '@everything/qr';

import type { KeyValueStore } from '../../../lib/storage';

/** Quiet zone around the code, in modules (the spec asks for 4). */
export const QUIET = 4;

/** A standalone black-on-white SVG of the code, with its quiet zone. */
export function qrSvg(matrix: QrMatrix, pixelsPerModule = 8): string {
  const total = matrix.size + QUIET * 2;
  const px = total * pixelsPerModule;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" ` +
    `viewBox="${-QUIET} ${-QUIET} ${total} ${total}" shape-rendering="crispEdges">` +
    `<rect x="${-QUIET}" y="${-QUIET}" width="${total}" height="${total}" fill="#fff"/>` +
    `<path d="${matrix.path}" fill="#000"/></svg>`
  );
}

/** Whole pixels per module for a PNG close to `target` px wide (crisp edges, no seams). */
export function pngScale(matrix: QrMatrix, target = 1024): number {
  return Math.max(1, Math.round(target / (matrix.size + QUIET * 2)));
}

/**
 * `BarcodeDetector` format names → the barcode type names @everything/qr (and the app)
 * use, so `barcodeLabel` and history entries match the app's.
 */
const DETECTOR_TYPES: Record<string, string> = {
  qr_code: 'qr',
  ean_13: 'ean13',
  ean_8: 'ean8',
  upc_a: 'upc_a',
  upc_e: 'upc_e',
  code_128: 'code128',
  code_39: 'code39',
  code_93: 'code93',
  pdf417: 'pdf417',
  aztec: 'aztec',
  data_matrix: 'datamatrix',
  itf: 'itf14',
  codabar: 'codabar',
};

export function detectorFormatToType(format: string): string {
  return DETECTOR_TYPES[format] ?? format.replace(/_/g, '');
}

export const HISTORY_KEY = 'everything:qr-history';

/** Saved scans (validated, deduped, newest first), or [] when none or unreadable. */
export function loadHistory(store: KeyValueStore | null): HistoryEntry[] {
  try {
    const raw = store?.getItem(HISTORY_KEY);
    return raw ? parseHistory(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveHistory(store: KeyValueStore | null, entries: readonly HistoryEntry[]): void {
  try {
    if (entries.length === 0) store?.removeItem(HISTORY_KEY);
    else store?.setItem(HISTORY_KEY, JSON.stringify(entries));
  } catch {
    // Full or blocked storage: history just isn't kept.
  }
}

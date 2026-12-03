import { File } from 'expo-file-system';

import { copyToOutput, deleteFile, toJpeg, type OutputFile } from '@/core/media';
import { PDFDocument, savePdf } from '@/core/pdf';

import type { ScannedPage } from './engine';

export type OutputKind = 'pdf' | 'images';

// PDF units are points (1/72 inch). A4 = 210×297 mm.
const A4: [number, number] = [595.28, 841.89];
/** ~A4 at 300 dpi — sharp when printed, without huge files. */
const MAX_EDGE_PX = 2480;

/** "scan-2026-12-03-1430" */
export function scanBaseName(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
  return `scan-${day}-${p(date.getHours())}${p(date.getMinutes())}`;
}

/** One A4 page per scan (landscape scans get a landscape page), image fitted and centred. */
export async function pagesToPdf(
  pages: readonly ScannedPage[],
  onProgress: (fraction: number) => void,
): Promise<OutputFile> {
  const doc = await PDFDocument.create();

  for (const [i, pg] of pages.entries()) {
    // One page at a time keeps memory flat even for long scans.
    const jpeg = await toJpeg(pg.uri, { width: 0, height: 0, maxEdge: MAX_EDGE_PX, quality: 0.85 });
    try {
      const embedded = await doc.embedJpg(await new File(jpeg.uri).bytes());
      const [pw, ph] = embedded.width > embedded.height ? [A4[1], A4[0]] : A4;
      const page = doc.addPage([pw, ph]);
      const scale = Math.min(pw / embedded.width, ph / embedded.height);
      const w = embedded.width * scale;
      const h = embedded.height * scale;
      page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    } finally {
      deleteFile(jpeg.uri);
    }
    onProgress((i + 1) / pages.length);
  }

  return savePdf(doc, `${scanBaseName()}.pdf`);
}

/** Copies each scan out as a JPEG: scan-…-1.jpg, scan-…-2.jpg, … */
export async function pagesToImages(
  pages: readonly ScannedPage[],
  onProgress: (fraction: number) => void,
): Promise<OutputFile[]> {
  const base = scanBaseName();
  const out: OutputFile[] = [];
  for (const [i, pg] of pages.entries()) {
    out.push(await copyToOutput(pg.uri, `${base}-${i + 1}.jpg`));
    onProgress((i + 1) / pages.length);
  }
  return out;
}

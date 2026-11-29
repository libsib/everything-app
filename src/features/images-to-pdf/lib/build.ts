import { File } from 'expo-file-system';

import { deleteFile, toJpeg, type OutputFile, type PickedImage } from '@/core/media';
import { PDFDocument, savePdf } from '@/core/pdf';

export type PageSize = 'fit' | 'a4';
export type Margin = 'none' | 'small';

// PDF units are points (1/72 inch). A4 = 210×297 mm.
const A4: [number, number] = [595.28, 841.89];
const MARGIN_PT: Record<Margin, number> = { none: 0, small: 24 };
/** ~A4 at 300 dpi — sharp when printed, without huge files. */
const MAX_EDGE_PX = 2480;

export async function imagesToPdf(
  images: readonly PickedImage[],
  { pageSize, margin }: { pageSize: PageSize; margin: Margin },
  onProgress: (fraction: number) => void,
): Promise<OutputFile> {
  const doc = await PDFDocument.create();
  const m = MARGIN_PT[margin];

  for (const [i, img] of images.entries()) {
    // One image at a time keeps memory flat even for long scans.
    const jpeg = await toJpeg(img.uri, {
      width: img.width,
      height: img.height,
      maxEdge: MAX_EDGE_PX,
      quality: 0.85,
    });
    try {
      const embedded = await doc.embedJpg(await new File(jpeg.uri).bytes());
      const landscape = embedded.width > embedded.height;

      // "fit": page matches the image's aspect ratio, long edge = A4 long edge.
      const [pw, ph] =
        pageSize === 'a4'
          ? landscape
            ? [A4[1], A4[0]]
            : A4
          : fitPage(embedded.width, embedded.height, A4[1]);

      const page = doc.addPage([pw, ph]);
      const scale = Math.min((pw - 2 * m) / embedded.width, (ph - 2 * m) / embedded.height);
      const w = embedded.width * scale;
      const h = embedded.height * scale;
      page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    } finally {
      deleteFile(jpeg.uri);
    }
    onProgress((i + 1) / images.length);
  }

  return savePdf(doc, 'images.pdf');
}

function fitPage(w: number, h: number, longEdge: number): [number, number] {
  return w >= h ? [longEdge, (longEdge * h) / w] : [(longEdge * w) / h, longEdge];
}

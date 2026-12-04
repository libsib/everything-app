import { File } from 'expo-file-system';
import {
  addImagePage,
  IMAGE_JPEG_QUALITY,
  IMAGE_MAX_EDGE_PX,
  type Margin,
  type PageSize,
} from '@everything/pdf/images-to-pdf';

import { deleteFile, toJpeg, type OutputFile, type PickedImage } from '@/core/media';
import { PDFDocument, savePdf } from '@/core/pdf';

export type { Margin, PageSize } from '@everything/pdf/images-to-pdf';

export async function imagesToPdf(
  images: readonly PickedImage[],
  { pageSize, margin }: { pageSize: PageSize; margin: Margin },
  onProgress: (fraction: number) => void,
): Promise<OutputFile> {
  const doc = await PDFDocument.create();

  for (const [i, img] of images.entries()) {
    // One image at a time keeps memory flat even for long scans.
    const jpeg = await toJpeg(img.uri, {
      width: img.width,
      height: img.height,
      maxEdge: IMAGE_MAX_EDGE_PX,
      quality: IMAGE_JPEG_QUALITY,
    });
    try {
      await addImagePage(doc, await new File(jpeg.uri).bytes(), { pageSize, margin });
    } finally {
      deleteFile(jpeg.uri);
    }
    onProgress((i + 1) / images.length);
  }

  return savePdf(doc, 'images.pdf');
}

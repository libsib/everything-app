import { Directory, File, Paths } from 'expo-file-system';

import { DOC_RES_CACHE_DIR } from '@/core/docs';
import { deleteFile } from '@/core/media';
import { loadPdf, savePdfBytes } from '@/core/pdf';

export type PageBox = { width: number; height: number };

/** A PDF ready to show: the file the native renderer reads, and each page's shape. */
export type ViewablePdf = { uri: string; pages: PageBox[]; temporary: boolean };

/**
 * Reads page sizes (crop box, turned by the page rotation) so the list can lay every page out
 * before rendering any. Encrypted PDFs throw PdfPasswordError until the password is given; the
 * native renderer can't take a password, so an unlocked temporary copy is written to the
 * cache and deleted when the viewer closes it (`releasePdf`).
 */
export async function openPdf(uri: string, password?: string): Promise<ViewablePdf> {
  const doc = await loadPdf(uri, password ? { password } : {});
  const pages = doc.getPages().map((page) => {
    const { width, height } = page.getCropBox();
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    return angle === 90 || angle === 270 ? { width: height, height: width } : { width, height };
  });
  if (!password) return { uri, pages, temporary: false };

  const dir = new Directory(Paths.cache, DOC_RES_CACHE_DIR);
  dir.create({ intermediates: true, idempotent: true });
  const copy = new File(dir, `unlocked-${Date.now().toString(36)}.pdf`);
  await copy.write(await savePdfBytes(doc));
  return { uri: copy.uri, pages, temporary: true };
}

export function releasePdf(pdf: ViewablePdf | null) {
  if (pdf?.temporary) deleteFile(pdf.uri);
}

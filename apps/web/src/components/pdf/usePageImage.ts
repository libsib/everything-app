import { useEffect, useState } from 'react';

import {
  closePreview,
  openPreview,
  pageSize,
  renderThumbnail,
  type PageSize,
  type PdfPreviewDoc,
} from './pdfjs';

/** A picked PDF the tool's worker has opened (with its password, if it needed one). */
export type OpenedPdf = { file: Blob; password?: string };

/** A page's displayed size in points and, once rendered, its image. */
export type PageImage = PageSize & { url?: string };

/**
 * The open document in pdf.js, for page images, when the tool's worker already checked the
 * file and password. `null` while it opens, or if pdf.js can't read it (tools then show blank
 * A4 pages). Closed when `doc` changes or the component goes away.
 */
export function usePreviewDoc(doc: OpenedPdf | null): PdfPreviewDoc | null {
  const [opened, setOpened] = useState<{ for: OpenedPdf; preview: PdfPreviewDoc } | null>(null);
  useEffect(() => {
    if (!doc) return;
    let active = true;
    openPreview(doc.file, doc.password).then(
      (preview) => {
        if (active) setOpened({ for: doc, preview });
        else closePreview(preview);
      },
      (e: unknown) => console.warn('Page previews unavailable', e),
    );
    return () => {
      active = false;
    };
  }, [doc]);
  const preview = opened?.for === doc ? opened.preview : null;
  useEffect(() => (preview ? () => closePreview(preview) : undefined), [preview]);
  return preview;
}

/**
 * Size and image of page `index`, `width` CSS pixels wide (rendered and cached by the shared
 * pdf.js renderer). The size comes first, so an overlay can be laid out before the image.
 */
export function usePageImage(
  preview: PdfPreviewDoc | null,
  index: number,
  width: number,
): PageImage | undefined {
  const [image, setImage] = useState<{
    preview: PdfPreviewDoc;
    index: number;
    width: number;
    page: PageImage;
  } | null>(null);
  useEffect(() => {
    if (!preview) return;
    const controller = new AbortController();
    void (async () => {
      const size = await pageSize(preview, index);
      if (controller.signal.aborted) return;
      setImage({ preview, index, width, page: size });
      const url = await renderThumbnail(preview, index, controller.signal, width);
      if (!controller.signal.aborted) setImage({ preview, index, width, page: { ...size, url } });
    })().catch((e: unknown) => {
      if (!controller.signal.aborted) console.warn('Page preview unavailable', e);
    });
    return () => controller.abort();
  }, [preview, index, width]);
  return image?.preview === preview && image.index === index && image.width === width
    ? image.page
    : undefined;
}

import { useCallback, useEffect, useState } from 'react';

import { pickPdfs, type PickedFile } from '../media';
import { errorMessage, loadPdf } from './index';
import { renderThumbnails, type PdfThumb } from './thumbnails';

export type LoadedPdf = { file: PickedFile; pages: number; thumbs: PdfThumb[] };

/**
 * Shared hook to pick a PDF (or load an incoming shared PDF) and render its page count + thumbnails.
 */
export function usePdfPreview(initialFile?: PickedFile | null, onLoaded?: (pages: number) => void) {
  const [doc, setDoc] = useState<LoadedPdf | null>(null);
  const [loading, setLoading] = useState(Boolean(initialFile));
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadFile = useCallback(
    async (file: PickedFile) => {
      setDoc(null);
      setLoadError(null);
      setLoading(true);
      try {
        const pages = (await loadPdf(file.uri)).getPageCount();
        const thumbs = await renderThumbnails(file.uri);
        setDoc({ file, pages, thumbs });
        onLoaded?.(pages);
      } catch (e) {
        setLoadError(errorMessage(e));
      } finally {
        setLoading(false);
      }
    },
    [onLoaded],
  );

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    (async () => {
      try {
        const pages = (await loadPdf(initialFile.uri)).getPageCount();
        const thumbs = await renderThumbnails(initialFile.uri);
        if (!active) return;
        setDoc({ file: initialFile, pages, thumbs });
        onLoaded?.(pages);
      } catch (e) {
        if (active) setLoadError(errorMessage(e));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialFile, onLoaded]);

  const choose = useCallback(async () => {
    const [file] = await pickPdfs({ multiple: false });
    if (!file) return null;
    await loadFile(file);
    return file;
  }, [loadFile]);

  return { doc, loading, loadError, choose };
}

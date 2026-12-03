import { useCallback, useEffect, useRef, useState } from 'react';

import { pickPdfs, type PickedFile } from '../media';
import { errorMessage, loadPdf } from './index';
import { renderThumbnails, type PdfThumb } from './thumbnails';

export type LoadedPdf = { file: PickedFile; pages: number; thumbs: PdfThumb[] };

async function fetchPreview(file: PickedFile): Promise<LoadedPdf> {
  const pages = (await loadPdf(file.uri)).getPageCount();
  const thumbs = await renderThumbnails(file.uri);
  return { file, pages, thumbs };
}

/**
 * Shared hook to pick a PDF (or load an incoming shared PDF) and render its page count + thumbnails.
 */
export function usePdfPreview(initialFile?: PickedFile | null, onLoaded?: (pages: number) => void) {
  const [doc, setDoc] = useState<LoadedPdf | null>(null);
  const [loading, setLoading] = useState(Boolean(initialFile));
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadSeq = useRef(0);
  const onLoadedRef = useRef(onLoaded);

  useEffect(() => {
    onLoadedRef.current = onLoaded;
  }, [onLoaded]);

  const loadFile = useCallback(async (file: PickedFile) => {
    const seq = ++loadSeq.current;
    setDoc(null);
    setLoadError(null);
    setLoading(true);
    try {
      const loaded = await fetchPreview(file);
      if (loadSeq.current !== seq) return;
      setDoc(loaded);
      onLoadedRef.current?.(loaded.pages);
    } catch (e) {
      if (loadSeq.current === seq) setLoadError(errorMessage(e));
    } finally {
      if (loadSeq.current === seq) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialFile) return;
    let active = true;
    const seq = ++loadSeq.current;
    (async () => {
      try {
        const loaded = await fetchPreview(initialFile);
        if (!active || loadSeq.current !== seq) return;
        setDoc(loaded);
        onLoadedRef.current?.(loaded.pages);
      } catch (e) {
        if (active && loadSeq.current === seq) setLoadError(errorMessage(e));
      } finally {
        if (active && loadSeq.current === seq) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialFile]);

  const choose = useCallback(async () => {
    const [file] = await pickPdfs({ multiple: false });
    if (!file) return null;
    await loadFile(file);
    return file;
  }, [loadFile]);

  return { doc, loading, loadError, choose };
}

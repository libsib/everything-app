import { useCallback, useEffect, useRef, useState } from 'react';

import { pickPdfs, type PickedFile } from '../media';
import { errorMessage, loadPdf, PdfPasswordError, writeUnlockedCopy } from './index';
import { renderThumbnails, type PdfThumb } from './thumbnails';

export type LoadedPdf = { file: PickedFile; pages: number; thumbs: PdfThumb[] };

/** Set when the picked PDF is encrypted and we're waiting for its password. */
export type PasswordRequest = { file: PickedFile; wrongPassword: boolean };

async function fetchPreview(file: PickedFile): Promise<LoadedPdf> {
  const pages = (await loadPdf(file.uri)).getPageCount();
  const thumbs = await renderThumbnails(file.uri);
  return { file, pages, thumbs };
}

/**
 * Shared hook to pick a PDF (or load an incoming shared PDF) and render its page count + thumbnails.
 * Password-protected PDFs set `passwordRequest`; call `unlock(password)` to continue with an
 * unlocked temp copy (same display name), so every tool works on it unchanged.
 */
export function usePdfPreview(initialFile?: PickedFile | null, onLoaded?: (pages: number) => void) {
  const [doc, setDoc] = useState<LoadedPdf | null>(null);
  const [loading, setLoading] = useState(Boolean(initialFile));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [passwordRequest, setPasswordRequest] = useState<PasswordRequest | null>(null);
  const loadSeq = useRef(0);
  const onLoadedRef = useRef(onLoaded);

  useEffect(() => {
    onLoadedRef.current = onLoaded;
  }, [onLoaded]);

  /** Applies the outcome of load `seq`; stale outcomes (from an older pick) are dropped. */
  const settle = useCallback(
    (seq: number, file: PickedFile, outcome: { loaded: LoadedPdf } | { error: unknown }) => {
      if (loadSeq.current !== seq) return;
      setLoading(false);
      if ('loaded' in outcome) {
        setPasswordRequest(null);
        setDoc(outcome.loaded);
        onLoadedRef.current?.(outcome.loaded.pages);
      } else if (outcome.error instanceof PdfPasswordError) {
        setPasswordRequest({ file, wrongPassword: outcome.error.wrongPassword });
      } else {
        setPasswordRequest(null);
        setLoadError(errorMessage(outcome.error));
      }
    },
    [],
  );

  const runLoad = useCallback(
    async (file: PickedFile, job: () => Promise<LoadedPdf>) => {
      const seq = ++loadSeq.current;
      setDoc(null);
      setLoadError(null);
      setLoading(true);
      try {
        settle(seq, file, { loaded: await job() });
      } catch (error) {
        settle(seq, file, { error });
      }
    },
    [settle],
  );

  const loadFile = useCallback(
    (file: PickedFile) => runLoad(file, () => fetchPreview(file)),
    [runLoad],
  );

  // A shared file arrives with the screen; `loading` already starts true for it.
  useEffect(() => {
    if (!initialFile) return;
    const seq = ++loadSeq.current;
    fetchPreview(initialFile).then(
      (loaded) => settle(seq, initialFile, { loaded }),
      (error) => settle(seq, initialFile, { error }),
    );
  }, [initialFile, settle]);

  const choose = useCallback(async () => {
    const [file] = await pickPdfs({ multiple: false });
    if (!file) return null;
    await loadFile(file);
    return file;
  }, [loadFile]);

  const unlock = useCallback(
    async (password: string) => {
      const request = passwordRequest;
      if (!request) return;
      const { file } = request;
      await runLoad(file, async () => {
        const copy = await writeUnlockedCopy(file.uri, file.name, password);
        const loaded = await fetchPreview({ ...file, uri: copy.uri, size: copy.size });
        return { ...loaded, file: { ...loaded.file, name: file.name } };
      });
    },
    [passwordRequest, runLoad],
  );

  return { doc, loading, loadError, choose, passwordRequest, unlock };
}

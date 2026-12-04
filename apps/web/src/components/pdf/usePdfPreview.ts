import { useCallback, useEffect, useRef, useState } from 'react';

import { closePreview, openPreview, PreviewPasswordError, type PdfPreviewDoc } from './pdfjs';

type Outcome =
  | { kind: 'ready'; doc: PdfPreviewDoc; pages: number; password?: string }
  | { kind: 'password'; wrongPassword: boolean }
  | { kind: 'error'; message: string };

async function open(file: File, password?: string): Promise<Outcome> {
  try {
    const doc = await openPreview(file, password);
    return { kind: 'ready', doc, pages: doc.numPages, password };
  } catch (e) {
    if (e instanceof PreviewPasswordError)
      return { kind: 'password', wrongPassword: e.wrongPassword };
    return { kind: 'error', message: e instanceof Error ? e.message : 'Could not read this PDF.' };
  }
}

/**
 * Opens the picked PDF with pdf.js for page previews (like mobile's `usePdfPreview`).
 * A password-protected PDF sets `passwordRequest`; `unlock(password)` tries again, and the
 * working password comes back as `password` so the tool's job can open the file too.
 */
export function usePdfPreview(file: File | null) {
  const [loaded, setLoaded] = useState<{ file: File; outcome: Outcome } | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const fileRef = useRef(file);

  useEffect(() => {
    fileRef.current = file;
    if (!file) return;
    let active = true;
    void open(file).then((outcome) => {
      if (active) setLoaded({ file, outcome });
      else if (outcome.kind === 'ready') closePreview(outcome.doc);
    });
    return () => {
      active = false;
    };
  }, [file]);

  // Free the previous document (and its thumbnails) when it's replaced or on leave.
  const loadedDoc = loaded?.outcome.kind === 'ready' ? loaded.outcome.doc : null;
  useEffect(() => (loadedDoc ? () => closePreview(loadedDoc) : undefined), [loadedDoc]);

  const unlock = useCallback((password: string) => {
    const target = fileRef.current;
    if (!target) return;
    setUnlocking(true);
    void open(target, password).then((outcome) => {
      setUnlocking(false);
      if (fileRef.current === target) setLoaded({ file: target, outcome });
      else if (outcome.kind === 'ready') closePreview(outcome.doc);
    });
  }, []);

  const outcome = file && loaded?.file === file ? loaded.outcome : null;
  return {
    /** True while the picked file is being opened. */
    loading: Boolean(file) && !outcome,
    unlocking,
    doc: outcome?.kind === 'ready' ? outcome.doc : null,
    pages: outcome?.kind === 'ready' ? outcome.pages : 0,
    /** The password that opened the file, if it needed one. */
    password: outcome?.kind === 'ready' ? outcome.password : undefined,
    passwordRequest: outcome?.kind === 'password' ? { wrongPassword: outcome.wrongPassword } : null,
    error: outcome?.kind === 'error' ? outcome.message : null,
    unlock,
  };
}

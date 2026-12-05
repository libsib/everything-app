import { useEffect, useState } from 'react';

import { fitLongEdge } from './canvasJpeg';
import { decodeImage } from './imageCodec';

/** A downscaled, upright bitmap for on-screen previews, plus the image's real size. */
export type PreviewBitmap = { bitmap: ImageBitmap; width: number; height: number };

/** Decodes `file` (EXIF rotation applied) and keeps a copy at most `maxEdge` px long. */
export async function loadPreview(file: File, maxEdge: number): Promise<PreviewBitmap> {
  const full = await decodeImage(file, file.name);
  const { width, height } = full;
  const size = fitLongEdge(width, height, maxEdge);
  if (size.width === width && size.height === height) return { bitmap: full, width, height };
  try {
    const bitmap = await createImageBitmap(full, {
      resizeWidth: size.width,
      resizeHeight: size.height,
      resizeQuality: 'high',
    });
    return { bitmap, width, height };
  } finally {
    full.close();
  }
}

export type PreviewState =
  | { state: 'empty' }
  | { state: 'loading' }
  | { state: 'ready'; preview: PreviewBitmap }
  | { state: 'error'; message: string };

type Loaded = { file: File; result: PreviewState };

/** `loadPreview` as state for one file; the bitmap is released when the file changes. */
export function usePreviewBitmap(file: File | null, maxEdge = 1600): PreviewState {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!file) return;
    let live = true;
    let bitmap: ImageBitmap | null = null;
    loadPreview(file, maxEdge).then(
      (preview) => {
        if (!live) {
          preview.bitmap.close();
          return;
        }
        bitmap = preview.bitmap;
        setLoaded({ file, result: { state: 'ready', preview } });
      },
      (e: unknown) => {
        if (live) {
          setLoaded({
            file,
            result: { state: 'error', message: e instanceof Error ? e.message : String(e) },
          });
        }
      },
    );
    return () => {
      live = false;
      bitmap?.close();
    };
  }, [file, maxEdge]);

  if (!file) return { state: 'empty' };
  return loaded?.file === file ? loaded.result : { state: 'loading' };
}

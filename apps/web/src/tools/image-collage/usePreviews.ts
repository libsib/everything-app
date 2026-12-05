import { useEffect, useRef, useState } from 'react';

import { loadPreview, type PreviewBitmap } from '../../lib/usePreviewBitmap';

export type Loaded = PreviewBitmap | { error: string };

/**
 * Small decoded copies of the picked photos for the live preview, loaded once per file.
 * Bitmaps of removed files (and all of them on unmount) are released.
 */
export function usePreviews(files: readonly File[], maxEdge = 800): ReadonlyMap<File, Loaded> {
  const [loaded, setLoaded] = useState<ReadonlyMap<File, Loaded>>(() => new Map());
  const requested = useRef(new Set<File>());
  const latest = useRef(loaded);
  const mounted = useRef(true);

  useEffect(() => {
    latest.current = loaded;
  }, [loaded]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const v of latest.current.values()) if ('bitmap' in v) v.bitmap.close();
    };
  }, []);

  useEffect(() => {
    const keep = new Set(files);
    for (const f of [...requested.current]) if (!keep.has(f)) requested.current.delete(f);
    const stale = [...latest.current.keys()].filter((f) => !keep.has(f));
    if (stale.length > 0) {
      for (const f of stale) {
        const v = latest.current.get(f);
        if (v && 'bitmap' in v) v.bitmap.close();
      }
      setLoaded((m) => new Map([...m].filter(([f]) => keep.has(f))));
    }

    for (const file of files) {
      if (requested.current.has(file)) continue;
      requested.current.add(file);
      loadPreview(file, maxEdge).then(
        (p) => {
          if (!mounted.current || !requested.current.has(file)) {
            p.bitmap.close();
            return;
          }
          setLoaded((m) => new Map(m).set(file, p));
        },
        (e: unknown) => {
          if (!mounted.current || !requested.current.has(file)) return;
          const error = e instanceof Error ? e.message : String(e);
          setLoaded((m) => new Map(m).set(file, { error }));
        },
      );
    }
  }, [files, maxEdge]);

  return loaded;
}

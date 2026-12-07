import type { Resource } from '@everything/docs';
import { useEffect, useRef, useState } from 'react';

import { useInView } from './useInView';

type Props = {
  resource: Resource | undefined;
  alt: string;
  scrollRoot: Element | null;
  /** Stretch to the full width (comic pages) instead of at most the width. */
  fitWidth?: boolean;
};

/**
 * An image from a document. Its object URL is made only when it first comes near the screen
 * and revoked on unmount, so a book with hundreds of pictures doesn't copy them all at once.
 */
export function ResourceImage({ resource, alt, scrollRoot, fitWidth }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const near = useInView(box, scrollRoot, '800px 0px', true);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!near || !resource || !img.current) return;
    const blob = new Blob([resource.bytes as Uint8Array<ArrayBuffer>], { type: resource.mime });
    const url = URL.createObjectURL(blob);
    img.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [near, resource]);

  if (!resource) return null;
  return (
    <div ref={box} className={loaded ? '' : 'min-h-40'}>
      <img
        ref={img}
        alt={alt}
        onLoad={() => setLoaded(true)}
        className={`mx-auto h-auto ${fitWidth ? 'w-full' : 'max-w-full'} ${loaded ? '' : 'invisible'}`}
      />
    </div>
  );
}

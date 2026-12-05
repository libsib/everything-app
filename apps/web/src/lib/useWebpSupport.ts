import { useEffect, useState } from 'react';

import { supportsWebpEncoding } from './imageCodec';

/** Whether this browser can save WebP: null while checking, then true/false. */
export function useWebpSupport(): boolean | null {
  const [supported, setSupported] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void supportsWebpEncoding().then((v) => {
      if (live) setSupported(v);
    });
    return () => {
      live = false;
    };
  }, []);
  return supported;
}

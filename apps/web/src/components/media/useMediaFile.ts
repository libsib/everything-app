import { useCallback, useRef, useState } from 'react';

import type { MediaInfo } from './MediaPlayer';

/** A picked video/audio file with its preview player's info and playback position. */
export function useMediaFile() {
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [currentMs, setCurrentMs] = useState(0);
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement>(null);

  const pick = useCallback((next: File | null) => {
    setFile(next);
    setInfo(null);
    setCurrentMs(0);
  }, []);

  /** Moves the preview to `ms` (clamped to the file). */
  const seek = useCallback((ms: number) => {
    const el = mediaRef.current;
    if (!el) return;
    const max = Number.isFinite(el.duration) ? el.duration * 1000 : ms;
    el.currentTime = Math.min(max, Math.max(0, ms)) / 1000;
  }, []);

  const ready = info?.playable === true ? info : null;
  return { file, info, ready, currentMs, mediaRef, pick, seek, setInfo, setCurrentMs };
}

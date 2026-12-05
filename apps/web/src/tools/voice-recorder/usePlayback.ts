import { useCallback, useEffect, useRef, useState } from 'react';

type Current = { id: string; url: string };

/**
 * One shared <audio> player for the recordings list: `toggle(id, blob)` plays/pauses that
 * recording (switching from another one), with its position for a progress bar.
 * The recording's own duration is used for the bar, since recorded WebM files often report
 * no duration to the browser.
 */
export function usePlayback() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const current = useRef<Current | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const element = useCallback(() => {
    if (audio.current) return audio.current;
    const el = new Audio();
    el.preload = 'auto';
    el.addEventListener('timeupdate', () => setPositionMs(el.currentTime * 1000));
    el.addEventListener('play', () => setPlaying(true));
    el.addEventListener('pause', () => setPlaying(false));
    el.addEventListener('ended', () => {
      setPlaying(false);
      setPositionMs(0);
    });
    audio.current = el;
    return el;
  }, []);

  const stop = useCallback(() => {
    const el = audio.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    if (current.current) URL.revokeObjectURL(current.current.url);
    current.current = null;
    setCurrentId(null);
    setPlaying(false);
    setPositionMs(0);
  }, []);

  useEffect(() => stop, [stop]);

  const toggle = useCallback(
    (id: string, blob: Blob) => {
      const el = element();
      setError(null);
      if (current.current?.id === id) {
        if (el.paused) void el.play().catch(() => setError('This recording can’t be played.'));
        else el.pause();
        return;
      }
      stop();
      const url = URL.createObjectURL(blob);
      current.current = { id, url };
      setCurrentId(id);
      el.src = url;
      void el.play().catch(() => setError('This browser can’t play this recording.'));
    },
    [element, stop],
  );

  return { currentId, playing, positionMs, error, toggle, stop };
}

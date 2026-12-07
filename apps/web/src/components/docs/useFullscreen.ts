import { useCallback, useEffect, useState } from 'react';

/** `native`: the Fullscreen API; `focus`: the element covers the page (iPhone Safari, refusals). */
export type FullscreenMode = 'native' | 'focus' | null;

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable ||
    t instanceof HTMLInputElement ||
    t instanceof HTMLTextAreaElement ||
    t instanceof HTMLSelectElement);

/**
 * Full screen for `element`: the Fullscreen API when the browser allows it, else a "focus" mode
 * the caller draws as `fixed inset-0`. The `f` key toggles it; Esc (or the browser) exits.
 */
export function useFullscreen(element: HTMLElement | null) {
  const [mode, setMode] = useState<FullscreenMode>(null);

  const enter = useCallback(async () => {
    if (!element) return;
    if (document.fullscreenEnabled && element.requestFullscreen) {
      try {
        await element.requestFullscreen();
        setMode('native');
        return;
      } catch {
        // Refused (e.g. not from a user gesture): fall back below.
      }
    }
    setMode('focus');
  }, [element]);

  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    setMode(null);
  }, []);

  const toggle = useCallback(() => {
    if (mode) exit();
    else void enter();
  }, [mode, enter, exit]);

  // Leaving native full screen with Esc or the browser's own controls.
  useEffect(() => {
    const sync = () => {
      if (!document.fullscreenElement) setMode((m) => (m === 'native' ? null : m));
    };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === 'f') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape' && mode === 'focus') {
        exit();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toggle, exit, mode]);

  // The page behind focus mode must not scroll.
  useEffect(() => {
    if (mode !== 'focus') return;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [mode]);

  // Leave full screen when the viewer closes.
  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    },
    [],
  );

  return { mode, active: mode !== null, toggle, exit };
}

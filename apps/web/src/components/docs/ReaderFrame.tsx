import { useEffect, useState, type ReactNode } from 'react';

import { Button } from '../ui';
import { useFullscreen } from './useFullscreen';
import { ViewerHeader } from './ViewerHeader';

/** In full screen the toolbar fades out after this long without mouse, touch or keys. */
const IDLE_MS = 3000;
/** The full-screen toolbar keeps the site's colours, so its controls read on any reader theme. */
const BAR_CLASS =
  'rounded-lg bg-white px-2 py-1 text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100';

type Props = {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  /** Controls shown only outside full screen (search, chapter list, notes…). */
  extra?: ReactNode;
  /** The slim toolbar, kept in full screen (page or chapter, prev/next, zoom or text size). */
  toolbar?: ReactNode;
  /** Background and text colour in full screen (the reader theme). */
  fullClass?: string;
  /** The reading surface. `full` is true in full screen: fill the space (`min-h-0 flex-1`). */
  children: (full: boolean) => ReactNode;
};

/**
 * The frame of every viewer: title and Close, extra controls, a toolbar with a full-screen
 * button (also the `f` key) and the reading surface. Full screen uses the Fullscreen API, or
 * covers the page where that's unavailable (iPhone Safari). The surface stays mounted when
 * switching, so the reading position is kept.
 */
export function ReaderFrame({
  title,
  subtitle,
  onClose,
  extra,
  toolbar,
  fullClass = 'bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100',
  children,
}: Props) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const { mode, active, toggle } = useFullscreen(frame);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    if (!active || !frame) return;
    let timer = setTimeout(() => setIdle(true), IDLE_MS);
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), IDLE_MS);
    };
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;
    for (const e of events) frame.addEventListener(e, wake, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const e of events) frame.removeEventListener(e, wake);
      setIdle(false);
    };
  }, [active, frame]);

  const hidden = active && idle;
  return (
    <div
      ref={setFrame}
      className={
        active
          ? `flex h-full w-full flex-col gap-2 p-2 ${fullClass} ${mode === 'focus' ? 'fixed inset-0 z-50' : ''}`
          : 'flex flex-col gap-4'
      }
    >
      {active ? null : <ViewerHeader title={title} subtitle={subtitle} onClose={onClose} />}
      {active ? null : extra}
      <div
        className={`flex flex-wrap items-center gap-x-4 gap-y-2 transition-opacity duration-300 focus-within:opacity-100 ${active ? BAR_CLASS : ''} ${hidden ? 'opacity-0' : ''}`}
      >
        {active ? (
          <span className="min-w-0 max-w-60 truncate text-sm font-medium" title={title}>
            {title}
          </span>
        ) : null}
        {toolbar}
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          icon={active ? 'fullscreen-exit' : 'fullscreen'}
          aria-label={active ? 'Exit full screen (F or Esc)' : 'Full screen (F)'}
          title={active ? 'Exit full screen (F or Esc)' : 'Full screen (F)'}
          onClick={toggle}
        >
          {active ? 'Exit' : null}
        </Button>
      </div>
      {children(active)}
    </div>
  );
}

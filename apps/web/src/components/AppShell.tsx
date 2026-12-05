import { Link, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useMediaQuery } from '../lib/useMediaQuery';
import { Icon } from './Icon';
import { Sidebar } from './Sidebar';

const SIDEBAR_ID = 'site-sidebar';

/** True when a key press is meant for a text field, not a page shortcut. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

/**
 * The page frame: a fixed sidebar on the left (md and up) and the page on the right.
 * On phones the sidebar is an off-canvas drawer behind a menu button in a slim top bar.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const desktop = useMediaQuery('(min-width: 48rem)');
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  const menuRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const focusSearchOnOpen = useRef(false);
  const drawer = open && !desktop;

  // Any navigation (links, back/forward) closes the drawer.
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }
  // Growing to desktop width closes it too, so it isn't open again after shrinking back.
  if (desktop && open) setOpen(false);

  // While the drawer is open: lock page scroll, move focus in, close on Esc.
  // When it closes, give focus back to the menu button.
  useEffect(() => {
    if (!drawer) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    if (focusSearchOnOpen.current) searchRef.current?.focus();
    else closeRef.current?.focus();
    focusSearchOnOpen.current = false;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const menu = menuRef.current;
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
      menu?.focus();
    };
  }, [drawer]);

  // "/" or Cmd/Ctrl+K focuses the tool search (opening the drawer on phones).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const slash = e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target);
      const cmdK = e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.altKey;
      if (!slash && !cmdK) return;
      e.preventDefault();
      if (desktop) {
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (open) {
        searchRef.current?.focus();
      } else {
        focusSearchOnOpen.current = true;
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [desktop, open]);

  return (
    <>
      <a
        href="#main"
        className="sr-only z-[60] rounded-md bg-accent px-3 py-2 text-sm font-medium text-accent-fg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      <header
        inert={drawer}
        className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-zinc-200 bg-white/95 px-3 backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/95"
      >
        <button
          ref={menuRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={drawer}
          aria-controls={SIDEBAR_ID}
          className="flex size-9 items-center justify-center rounded-md text-zinc-700 outline-none hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-accent dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <Icon name="menu" size={20} />
        </button>
        <Link
          to="/"
          className="flex items-center gap-2 rounded-md px-1 text-[15px] font-semibold tracking-tight outline-none focus-visible:outline-2 focus-visible:outline-accent"
        >
          <img src="/favicon.svg" alt="" width={20} height={20} />
          Everything
        </Link>
      </header>

      {drawer ? (
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-zinc-950/40 md:hidden"
        />
      ) : null}

      <div
        id={SIDEBAR_ID}
        role={drawer ? 'dialog' : undefined}
        aria-modal={drawer ? true : undefined}
        aria-label={drawer ? 'Menu' : undefined}
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-zinc-200 bg-white duration-200 motion-reduce:transition-none md:z-20 md:w-65 md:max-w-none md:translate-x-0 dark:border-zinc-800 dark:bg-zinc-950 ${
          // Visibility only animates on close, so the drawer is focusable as soon as it opens.
          open
            ? 'translate-x-0 transition-[translate]'
            : 'transition-[translate,visibility] max-md:invisible max-md:-translate-x-full'
        }`}
      >
        <Sidebar
          searchRef={searchRef}
          closeRef={closeRef}
          onClose={() => setOpen(false)}
          onNavigate={() => setOpen(false)}
        />
      </div>

      <main id="main" tabIndex={-1} inert={drawer} className="outline-none md:pl-65">
        {children}
      </main>
    </>
  );
}

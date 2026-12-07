import { categories, toolsByCategory, type ToolCategory, type ToolInfo } from '@everything/catalog';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type Ref } from 'react';

import { loadWebOutputHistory, subscribeWebHistory } from '../lib/history';
import { recordRecentWebTool } from '../lib/prefs';
import { matchesTitleOrKeywords, queryWords } from '../lib/search';
import { RELEASES_URL, REPO_URL, worksInBrowser } from '../lib/site';
import { browserStore } from '../lib/storage';
import { useThemeMode, type WebThemeMode } from '../lib/theme';
import { useLatestRelease } from '../lib/useLatestRelease';
import { Icon, type IconName } from './Icon';

const GROUPS = toolsByCategory();
const COLLAPSED_KEY = 'everything.sidebar.collapsed';
const FOOTER_OPEN_KEY = 'everything.sidebar.footerOpen';

const focusRing =
  'outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';

function readCollapsed(): ToolCategory[] {
  try {
    const raw = browserStore()?.getItem(COLLAPSED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? (parsed.filter((id) => categories.some((c) => c.id === id)) as ToolCategory[])
      : [];
  } catch {
    return [];
  }
}

function saveCollapsed(ids: readonly ToolCategory[]) {
  try {
    browserStore()?.setItem(COLLAPSED_KEY, JSON.stringify(ids));
  } catch {
    // Storage full or blocked: the groups just won't be remembered.
  }
}

type Props = {
  /** The search input, so the "/" and Cmd+K shortcuts can focus it. */
  searchRef: Ref<HTMLInputElement>;
  /** Called after any link in the sidebar is followed (closes the mobile drawer). */
  onNavigate: () => void;
  /** Shown as a close button on phones, where the sidebar is a drawer. */
  onClose: () => void;
  closeRef: Ref<HTMLButtonElement>;
};

/** The site navigation: wordmark, quick search, tools by category and the site links. */
export function Sidebar({ searchRef, onNavigate, onClose, closeRef }: Props) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<ToolCategory[]>(readCollapsed);
  const listRef = useRef<HTMLDivElement>(null);
  const searchId = useId();

  const words = queryWords(query);
  const searching = words.length > 0;
  const matches = (tool: ToolInfo) => matchesTitleOrKeywords(tool, words);
  const firstMatch = searching ? categories.flatMap((c) => GROUPS[c.id]).find(matches) : undefined;
  const activeId = pathname.startsWith('/tools/') ? pathname.slice('/tools/'.length) : undefined;

  // Keep the current tool visible in the (independently scrolling) list.
  useEffect(() => {
    if (!activeId) return;
    listRef.current
      ?.querySelector<HTMLElement>(`a[data-tool="${CSS.escape(activeId)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  const toggle = (id: ToolCategory) => {
    const next = collapsed.includes(id) ? collapsed.filter((c) => c !== id) : [...collapsed, id];
    setCollapsed(next);
    saveCollapsed(next);
  };

  const followed = () => {
    setQuery('');
    onNavigate();
  };

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && firstMatch) {
      e.preventDefault();
      void navigate({ to: '/tools/$toolId', params: { toolId: firstMatch.id } });
      followed();
    } else if (e.key === 'ArrowDown') {
      const first = listRef.current?.querySelector<HTMLAnchorElement>('a[data-tool]');
      if (first) {
        e.preventDefault();
        first.focus();
      }
    } else if (e.key === 'Escape' && query) {
      // Clear first; a second Esc closes the drawer on phones.
      e.preventDefault();
      setQuery('');
    }
  };

  return (
    <nav aria-label="Site" className="flex h-full flex-col">
      <div className="flex flex-col gap-3 px-3 pt-4 pb-3">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            onClick={followed}
            className={`flex items-center gap-2 rounded-md px-2 py-1 text-[15px] font-semibold tracking-tight ${focusRing}`}
          >
            <img src="/favicon.svg" alt="" width={20} height={20} />
            Everything
          </Link>
          <div className="flex items-center gap-1">
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="Everything on GitHub (opens in a new tab)"
              title="GitHub"
              className={`flex size-9 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white ${focusRing}`}
            >
              <Icon name="github" size={18} />
            </a>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className={`flex size-9 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 md:hidden dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white ${focusRing}`}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>

        <div className="relative">
          <label htmlFor={searchId} className="sr-only">
            Search tools
          </label>
          <Icon
            name="magnify"
            size={16}
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
          />
          <input
            ref={searchRef}
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKey}
            placeholder="Search tools"
            autoComplete="off"
            aria-describedby={`${searchId}-hint`}
            className="w-full rounded-md border border-zinc-200 bg-white py-1.5 pr-8 pl-8 text-base outline-none placeholder:text-zinc-400 focus:border-accent focus:ring-1 focus:ring-accent md:text-sm dark:border-zinc-800 dark:bg-zinc-950 dark:placeholder:text-zinc-500"
          />
          <kbd
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border border-zinc-200 px-1.5 font-sans text-[11px] leading-4 text-zinc-500 dark:border-zinc-700 dark:text-zinc-400 ${query ? '' : 'md:block'}`}
          >
            /
          </kbd>
          <span id={`${searchId}-hint`} className="sr-only">
            Press Enter to open the first match. Shortcut: slash or Command K.
          </span>
        </div>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
        {searching && !firstMatch ? (
          <p className="px-2 py-2 text-sm text-zinc-500 dark:text-zinc-400" role="status">
            No tools match “{query.trim()}”.
          </p>
        ) : null}
        {categories.map((category) => {
          const items = GROUPS[category.id].filter(matches);
          if (items.length === 0) return null;
          const hasActive = items.some((t) => t.id === activeId);
          const open = searching || hasActive || !collapsed.includes(category.id);
          const listId = `${searchId}-${category.id}`;
          return (
            <div key={category.id} className="mt-3 first:mt-1">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={listId}
                disabled={searching || hasActive}
                onClick={() => toggle(category.id)}
                className={`flex w-full items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 disabled:cursor-default disabled:hover:text-zinc-500 dark:text-zinc-400 dark:hover:text-white dark:disabled:hover:text-zinc-400 ${focusRing}`}
              >
                <span className="flex-1 text-left">{category.label}</span>
                <Icon
                  name="chevron-down"
                  size={16}
                  className={`transition-transform motion-reduce:transition-none ${open ? '' : '-rotate-90'}`}
                />
              </button>
              <ul id={listId} hidden={!open} className="mt-0.5 flex flex-col gap-px">
                {items.map((tool) => (
                  <li key={tool.id}>
                    <ToolLink tool={tool} active={tool.id === activeId} onClick={followed} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <SidebarFooter onNavigate={followed} />
    </nav>
  );
}

function ToolLink({
  tool,
  active,
  onClick,
}: {
  tool: ToolInfo;
  active: boolean;
  onClick: () => void;
}) {
  const web = worksInBrowser(tool);
  const tone = active
    ? 'bg-zinc-100 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-white'
    : web
      ? 'text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-white'
      : 'text-zinc-500 hover:bg-zinc-50 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200';
  return (
    <Link
      to="/tools/$toolId"
      params={{ toolId: tool.id }}
      data-tool={tool.id}
      aria-current={active ? 'page' : undefined}
      onClick={() => {
        recordRecentWebTool(tool.id);
        onClick();
      }}
      className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm ${tone} ${focusRing}`}
    >
      <Icon
        name={tool.icon}
        size={16}
        className={`shrink-0 ${active ? '' : 'text-zinc-400 dark:text-zinc-500'}`}
      />
      <span className="min-w-0 flex-1 truncate">{tool.title}</span>
      {web ? null : (
        <span
          className="shrink-0 rounded border border-zinc-200 px-1 text-[10px] leading-4 font-medium text-zinc-500 dark:border-zinc-700 dark:text-zinc-400"
          title="Only in the Android app"
        >
          App
          <span className="sr-only"> only</span>
        </span>
      )}
    </Link>
  );
}

const THEME_OPTIONS: readonly { mode: WebThemeMode; label: string; icon: IconName }[] = [
  { mode: 'system', label: 'System', icon: 'monitor' },
  { mode: 'light', label: 'Light', icon: 'white-balance-sunny' },
  { mode: 'dark', label: 'Dark', icon: 'weather-night' },
];

function SidebarFooter({ onNavigate }: { onNavigate: () => void }) {
  const release = useLatestRelease();
  const [themeMode, setThemeMode] = useThemeMode();
  const [historyCount, setHistoryCount] = useState(0);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void loadWebOutputHistory().then((items) => {
        if (active) setHistoryCount(items.length);
      });
    };
    refresh();
    const unsub = subscribeWebHistory(refresh);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const [open, setOpen] = useState(() => browserStore()?.getItem(FOOTER_OPEN_KEY) === '1');
  const footerId = useId();
  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    try {
      browserStore()?.setItem(FOOTER_OPEN_KEY, next ? '1' : '0');
    } catch {
      // Storage blocked: the choice just isn't remembered.
    }
  };

  const base = `flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-zinc-50 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-white ${focusRing}`;
  const idle = 'text-zinc-600 dark:text-zinc-400';
  const active = 'font-medium text-zinc-900 dark:text-white';
  return (
    <div className="flex flex-col gap-1 border-t border-zinc-200 px-3 py-3 dark:border-zinc-800">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={footerId}
        onClick={toggleOpen}
        className={`flex w-full items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white ${focusRing}`}
      >
        <span className="flex-1 text-left">Theme & links</span>
        <Icon
          name="chevron-down"
          size={16}
          className={`transition-transform motion-reduce:transition-none ${open ? '' : '-rotate-90'}`}
        />
      </button>
      <div id={footerId} hidden={!open} className="flex flex-col gap-1">
        <div
          role="group"
          aria-label="Color theme"
          className="mb-1 grid grid-cols-3 gap-0.5 rounded-md border border-zinc-200 bg-zinc-100/70 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
        >
          {THEME_OPTIONS.map((opt) => {
            const selected = themeMode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                aria-pressed={selected}
                onClick={() => setThemeMode(opt.mode)}
                className={`flex items-center justify-center gap-1 rounded px-1.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:outline-2 focus-visible:outline-accent ${
                  selected
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                <Icon name={opt.icon} size={13} />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <Link
          to="/tools"
          onClick={onNavigate}
          className={base}
          inactiveProps={{ className: idle }}
          activeOptions={{ exact: true, includeSearch: false }}
          activeProps={{ className: active, 'aria-current': 'page' }}
        >
          All tools
        </Link>
        <Link
          to="/history"
          onClick={onNavigate}
          className={base}
          inactiveProps={{ className: idle }}
          activeProps={{ className: active, 'aria-current': 'page' }}
        >
          <span className="flex-1">Recent outputs</span>
          {historyCount > 0 ? (
            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {historyCount}
            </span>
          ) : null}
        </Link>
        <Link
          to="/privacy"
          onClick={onNavigate}
          className={base}
          inactiveProps={{ className: idle }}
          activeProps={{ className: active, 'aria-current': 'page' }}
        >
          Privacy
        </Link>
        <Link
          to="/licenses"
          onClick={onNavigate}
          className={base}
          inactiveProps={{ className: idle }}
          activeProps={{ className: active, 'aria-current': 'page' }}
        >
          Licences
        </Link>
        <a href={REPO_URL} className={`${base} ${idle}`} target="_blank" rel="noreferrer">
          <Icon name="github" size={16} className="shrink-0" />
          <span className="flex-1">GitHub</span>
          <Icon name="open-in-new" size={14} className="text-zinc-400 dark:text-zinc-500" />
        </a>
      </div>
      <a
        href={release?.apkUrl ?? RELEASES_URL}
        className={`${base} font-medium text-zinc-900 dark:text-zinc-100`}
      >
        <Icon name="android" size={16} className="shrink-0" />
        <span className="flex-1">Get the Android app</span>
        {release ? (
          <span className="text-xs text-zinc-500 dark:text-zinc-400">{release.version}</span>
        ) : null}
      </a>
    </div>
  );
}

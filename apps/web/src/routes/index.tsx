import { categories, getTool, tools, toolsByCategory, type ToolInfo } from '@everything/catalog';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMemo } from 'react';

import { DownloadButton } from '../components/DownloadButton';
import { Icon } from '../components/Icon';
import { Page } from '../components/Page';
import { ToolList } from '../components/ToolList';
import { buttonClass } from '../components/ui/buttonStyles';
import { categoryBadgeClass } from '../lib/categoryTone';
import { useWebPrefs } from '../lib/prefs';
import { worksInBrowser } from '../lib/site';

export const Route = createFileRoute('/')({
  component: Home,
});

const GROUPS = toolsByCategory();
const BROWSER_COUNT = tools.filter(worksInBrowser).length;

const plural = (n: number) => `${n} ${n === 1 ? 'tool' : 'tools'}`;

function Home() {
  const { prefs, isPinned, togglePin, recordRecent } = useWebPrefs();
  const pinnedTools = useMemo(
    () => prefs.pinnedToolIds.map((id) => getTool(id)).filter((t): t is ToolInfo => Boolean(t)),
    [prefs.pinnedToolIds],
  );

  return (
    <Page wide>
      <section className="md:pt-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Every file tool you need, in one private app.
        </h1>
        <p className="mt-4 max-w-xl text-zinc-600 dark:text-zinc-400">
          {tools.length} tools for PDFs, video, audio, images and everyday tasks. Everything runs on
          your device, so your files are never uploaded.
        </p>
        <div className="mt-8 flex flex-wrap items-start gap-3">
          <DownloadButton />
          <Link to="/tools" search={{ web: true }} className={buttonClass('secondary')}>
            Try {BROWSER_COUNT} in your browser
          </Link>
        </div>
      </section>

      {pinnedTools.length > 0 ? (
        <section className="mt-12" aria-labelledby="home-pinned">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="home-pinned" className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
              Pinned tools
            </h2>
            <Link
              to="/tools"
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              View all →
            </Link>
          </div>
          <ToolList
            tools={pinnedTools}
            isPinned={isPinned}
            onTogglePin={togglePin}
            onOpen={recordRecent}
          />
        </section>
      ) : null}

      <section className="mt-14" aria-labelledby="categories">
        <h2 id="categories" className="mb-3 text-sm font-medium text-zinc-500 dark:text-zinc-400">
          Categories
        </h2>
        <ul className="grid grid-cols-2 gap-0 border-t border-l border-zinc-200 sm:grid-cols-3 lg:grid-cols-5 dark:border-zinc-800">
          {categories.map((category) => {
            const items = GROUPS[category.id];
            const inBrowser = items.filter(worksInBrowser).length;
            return (
              <li
                key={category.id}
                className="group relative aspect-square border-r border-b border-zinc-200 bg-white transition-colors duration-200 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-900/90"
              >
                <Link
                  to="/tools"
                  search={{ category: category.id }}
                  className="flex h-full w-full flex-col justify-between p-4 outline-none focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:p-5"
                >
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105 ${categoryBadgeClass(category.id)}`}
                  >
                    <Icon name={category.icon} size={19} />
                  </span>

                  <div className="my-auto w-full py-1">
                    <span className="relative left-1/2 block w-max max-w-full -translate-x-1/2 text-center text-[15px] font-semibold text-zinc-900 transition-all duration-200 ease-out group-focus-within:left-0 group-focus-within:translate-x-0 group-focus-within:text-left group-hover:left-0 group-hover:translate-x-0 group-hover:text-left dark:text-zinc-100 [@media(hover:none)]:left-0 [@media(hover:none)]:translate-x-0 [@media(hover:none)]:text-left">
                      {category.label}
                    </span>
                    <div className="grid grid-rows-[0fr] opacity-0 transition-all duration-200 ease-out group-focus-within:grid-rows-[1fr] group-focus-within:opacity-100 group-hover:grid-rows-[1fr] group-hover:opacity-100 [@media(hover:none)]:grid-rows-[1fr] [@media(hover:none)]:opacity-100">
                      <div className="overflow-hidden">
                        <p className="pt-1 text-left text-xs text-zinc-600 dark:text-zinc-400">
                          {plural(items.length)}
                          {inBrowser > 0 ? ` · ${inBrowser} on web` : ''}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                    <span>{plural(items.length)}</span>
                    <Icon
                      name="arrow-top-right"
                      size={14}
                      className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-zinc-900 dark:group-hover:text-zinc-100"
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="mt-10 text-sm text-zinc-500 dark:text-zinc-400">
        No account, no tracking, and almost every tool works offline.{' '}
        <Link
          to="/privacy"
          className="text-zinc-900 underline underline-offset-2 dark:text-zinc-100"
        >
          How your files are handled
        </Link>
      </p>
    </Page>
  );
}

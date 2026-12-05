import { categories, tools, toolsByCategory } from '@everything/catalog';
import { createFileRoute, Link } from '@tanstack/react-router';

import { DownloadButton } from '../components/DownloadButton';
import { Icon } from '../components/Icon';
import { Page } from '../components/Page';
import { buttonClass } from '../components/ui/buttonStyles';
import { worksInBrowser } from '../lib/site';

export const Route = createFileRoute('/')({
  component: Home,
});

const GROUPS = toolsByCategory();
const BROWSER_COUNT = tools.filter(worksInBrowser).length;

const plural = (n: number) => `${n} ${n === 1 ? 'tool' : 'tools'}`;

function Home() {
  return (
    <Page>
      <section className="md:pt-6">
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

      <section className="mt-16" aria-labelledby="categories">
        <h2 id="categories" className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
          Categories
        </h2>
        <ul className="mt-3 divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {categories.map((category) => {
            const items = GROUPS[category.id];
            const inBrowser = items.filter(worksInBrowser).length;
            return (
              <li key={category.id}>
                <Link
                  to="/tools"
                  search={{ category: category.id }}
                  className="flex h-full items-center gap-3 px-4 py-3.5 transition-colors outline-none hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent dark:hover:bg-zinc-900"
                >
                  <Icon
                    name={category.icon}
                    size={18}
                    className="shrink-0 text-zinc-500 dark:text-zinc-400"
                  />
                  <span className="flex-1 font-medium">{category.label}</span>
                  <span className="text-sm text-zinc-500 dark:text-zinc-400">
                    {plural(items.length)}
                    {inBrowser > 0 ? ` · ${inBrowser} on the web` : ''}
                  </span>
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

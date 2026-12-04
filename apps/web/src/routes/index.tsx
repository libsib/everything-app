import { categories, getTool, tools, toolsByCategory } from '@everything/catalog';
import { createFileRoute, Link } from '@tanstack/react-router';

import { CategoryCard } from '../components/CategoryCard';
import { DownloadButton } from '../components/DownloadButton';
import { Icon } from '../components/Icon';
import { ToolCard } from '../components/ToolCard';
import { worksInBrowser } from '../lib/site';

export const Route = createFileRoute('/')({
  component: Home,
});

const HIGHLIGHTS = [
  getTool('pdf-merge'),
  getTool('compress-target'),
  getTool('doc-scan'),
  getTool('video-compress'),
  getTool('image-metadata'),
  getTool('file-encrypt'),
];

const BROWSER_TOOLS = tools.filter(worksInBrowser);

const PRIVACY_POINTS = [
  {
    icon: 'shield-lock-outline',
    title: 'Files stay on your phone',
    text: 'PDFs, videos, photos and audio are processed on the device. Nothing is uploaded.',
  },
  {
    icon: 'incognito',
    title: 'No account, no tracking',
    text: 'No sign-up and no analytics. Open the app and use it.',
  },
  {
    icon: 'wifi-off',
    title: 'Works offline',
    text: 'Almost every tool works without a connection. The exceptions are listed on the privacy page.',
  },
];

function Home() {
  const counts = toolsByCategory();
  return (
    <>
      <section className="mx-auto max-w-5xl px-4 pt-16 pb-12 sm:pt-24">
        <p className="mb-4 text-sm font-semibold text-indigo-600 dark:text-indigo-400">
          {tools.length} tools · one app · free
        </p>
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          Every file tool you need, in one private app.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-zinc-600 dark:text-zinc-400">
          Everything merges PDFs, compresses video, converts images, cuts audio and much more.
          Everything runs on your phone — files never leave your device.
        </p>
        <div className="mt-8 flex flex-wrap items-start gap-4">
          <DownloadButton />
          <Link
            to="/tools"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 px-5 py-3 font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            <Icon name="magnify" size={20} />
            Browse all tools
          </Link>
        </div>
      </section>

      {BROWSER_TOOLS.length > 0 ? (
        <section className="mx-auto max-w-5xl px-4 py-10">
          <div className="rounded-3xl border border-emerald-200 bg-emerald-50/50 p-6 sm:p-8 dark:border-emerald-500/20 dark:bg-emerald-500/5">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Try in your browser</h2>
                <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                  No install. These run right on this page — files never leave your device.
                </p>
              </div>
              <Link
                to="/tools"
                search={{ web: true }}
                className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                All browser tools →
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {BROWSER_TOOLS.map((tool) => (
                <ToolCard key={tool.id} tool={tool} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="mx-auto max-w-5xl px-4 py-10">
        <h2 className="mb-5 text-2xl font-bold tracking-tight">Categories</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((category) => (
            <CategoryCard
              key={category.id}
              category={category}
              count={counts[category.id].length}
            />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight">Popular tools</h2>
          <Link
            to="/tools"
            className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            See all {tools.length} →
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {HIGHLIGHTS.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-3xl bg-zinc-50 p-6 sm:p-10 dark:bg-zinc-900">
          <h2 className="text-2xl font-bold tracking-tight">Private by design</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-3">
            {PRIVACY_POINTS.map((point) => (
              <div key={point.title} className="flex flex-col gap-2">
                <Icon
                  name={point.icon}
                  size={28}
                  className="text-indigo-600 dark:text-indigo-400"
                />
                <h3 className="font-semibold">{point.title}</h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{point.text}</p>
              </div>
            ))}
          </div>
          <Link
            to="/privacy"
            className="mt-6 inline-block text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Read the privacy details →
          </Link>
        </div>
      </section>
    </>
  );
}

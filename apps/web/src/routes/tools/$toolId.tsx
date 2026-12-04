import { getCategory, getTool } from '@everything/catalog';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';

import { DownloadButton } from '../../components/DownloadButton';
import { Icon } from '../../components/Icon';
import { NotFound } from '../../components/NotFound';
import { PlatformBadge } from '../../components/PlatformBadge';

export const Route = createFileRoute('/tools/$toolId')({
  loader: ({ params }) => {
    const tool = getTool(params.toolId);
    if (!tool) throw notFound();
    return tool;
  },
  component: ToolPage,
  notFoundComponent: () => (
    <NotFound title="Tool not found" message="We don't have a tool with that name." />
  ),
});

function ToolPage() {
  const tool = Route.useLoaderData();
  const category = getCategory(tool.category);

  return (
    <section className="mx-auto max-w-3xl px-4 py-12">
      <Link
        to="/tools"
        className="inline-flex items-center gap-1 text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
      >
        <Icon name="arrow-left" size={18} />
        All tools
      </Link>

      <div className="mt-6 flex items-start gap-4">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
          <Icon name={tool.icon} size={36} />
        </span>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{tool.title}</h1>
          <p className="mt-2 text-lg text-zinc-600 dark:text-zinc-400">{tool.description}</p>
        </div>
      </div>

      <dl className="mt-8 grid grid-cols-2 gap-4 rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800">
        <div>
          <dt className="text-sm text-zinc-500 dark:text-zinc-400">Category</dt>
          <dd className="mt-1">
            <Link
              to="/tools"
              search={{ category: category.id }}
              className="inline-flex items-center gap-1.5 font-medium hover:underline"
            >
              <Icon name={category.icon} size={18} />
              {category.label}
            </Link>
          </dd>
        </div>
        <div>
          <dt className="text-sm text-zinc-500 dark:text-zinc-400">Works on</dt>
          <dd className="mt-1">
            <PlatformBadge platforms={tool.platforms} />
          </dd>
        </div>
      </dl>

      <div className="mt-8 rounded-2xl bg-zinc-50 p-6 dark:bg-zinc-900">
        <h2 className="text-xl font-semibold">Get the app</h2>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          {tool.title} runs on your phone, so your files never leave your device.
        </p>
        <div className="mt-5">
          <DownloadButton />
        </div>
        <p className="mt-5 flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
          <Icon name="web" size={18} />
          Coming to the web later.
        </p>
      </div>
    </section>
  );
}

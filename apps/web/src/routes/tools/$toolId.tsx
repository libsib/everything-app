import { getCategory, getTool, tools } from '@everything/catalog';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';

import { DownloadButton } from '../../components/DownloadButton';
import { Icon } from '../../components/Icon';
import { NotFound } from '../../components/NotFound';
import { platformLabel } from '../../lib/site';
import { PlatformBadge } from '../../components/PlatformBadge';
import { getWebTool } from '../../tools/registry';
import { ToolHost } from '../../tools/ToolHost';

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
  const webTool = getWebTool(tool.id);
  if (webTool) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <BackLink />
        <div className="mt-5 flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 sm:size-14 dark:bg-indigo-500/10 dark:text-indigo-400">
            <Icon name={tool.icon} size={30} />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{tool.title}</h1>
            <p className="mt-1 text-zinc-600 sm:text-lg dark:text-zinc-400">{tool.description}</p>
          </div>
        </div>
        <p className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
          <Icon name="shield-lock-outline" size={18} className="shrink-0" />
          Runs in your browser — files never leave your device.
        </p>
        <div className="mt-6">
          {/* key: a new tool gets a fresh error boundary and state. */}
          <ToolHost key={tool.id} tool={webTool} />
        </div>
        <div className="mt-12 flex flex-col gap-4 rounded-2xl bg-zinc-50 p-6 sm:flex-row sm:items-center dark:bg-zinc-900">
          <p className="flex-1 text-zinc-600 dark:text-zinc-400">
            {`Also in the Everything app for ${platformLabel(tool.platforms.filter((p) => p !== 'web'))}, with ${tools.length - 1} more tools.`}
          </p>
          <DownloadButton />
        </div>
      </section>
    );
  }
  return <AppOnlyToolPage />;
}

function BackLink() {
  return (
    <Link
      to="/tools"
      className="inline-flex items-center gap-1 text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
    >
      <Icon name="arrow-left" size={18} />
      All tools
    </Link>
  );
}

function AppOnlyToolPage() {
  const tool = Route.useLoaderData();
  const category = getCategory(tool.category);

  return (
    <section className="mx-auto max-w-3xl px-4 py-12">
      <BackLink />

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

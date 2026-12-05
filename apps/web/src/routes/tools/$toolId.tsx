import { getCategory, getTool, tools } from '@everything/catalog';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';

import { DownloadButton } from '../../components/DownloadButton';
import { Icon } from '../../components/Icon';
import { NotFound } from '../../components/NotFound';
import { Page, PageHeader } from '../../components/Page';
import { platformLabel, RELEASES_URL } from '../../lib/site';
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

const linkClass = 'text-zinc-900 underline underline-offset-2 dark:text-zinc-100';

function ToolPage() {
  const tool = Route.useLoaderData();
  const webTool = getWebTool(tool.id);
  if (!webTool) return <AppOnlyToolPage />;
  const appPlatforms = platformLabel(tool.platforms.filter((p) => p !== 'web'));
  return (
    <Page>
      <PageHeader
        title={tool.title}
        description={tool.description}
        meta={
          <span className="inline-flex items-center gap-1.5">
            <Icon name="shield-lock-outline" size={14} className="shrink-0" />
            Runs in your browser. Files never leave your device.
          </span>
        }
      />
      {/* key: a new tool gets a fresh error boundary and state. */}
      <ToolHost key={tool.id} tool={webTool} />
      <p className="mt-14 border-t border-zinc-200 pt-6 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        {`Also in the Everything app for ${appPlatforms}, with ${tools.length - 1} more tools. `}
        <a href={RELEASES_URL} className={linkClass}>
          Get the Android app
        </a>
      </p>
    </Page>
  );
}

function AppOnlyToolPage() {
  const tool = Route.useLoaderData();
  const category = getCategory(tool.category);

  return (
    <Page>
      <PageHeader
        title={tool.title}
        description={tool.description}
        meta="In the Everything app. Not available in the browser yet."
      />

      <dl className="grid grid-cols-2 gap-4 rounded-lg border border-zinc-200 p-4 text-sm dark:border-zinc-800">
        <div>
          <dt className="text-zinc-500 dark:text-zinc-400">Category</dt>
          <dd className="mt-1">
            <Link to="/tools" search={{ category: category.id }} className={linkClass}>
              {category.label}
            </Link>
          </dd>
        </div>
        <div>
          <dt className="text-zinc-500 dark:text-zinc-400">Works on</dt>
          <dd className="mt-1">{platformLabel(tool.platforms)}</dd>
        </div>
      </dl>

      <section className="mt-10">
        <h2 className="font-semibold">Get the app</h2>
        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
          {tool.title} runs on your phone, so your files never leave your device.
        </p>
        <div className="mt-5">
          <DownloadButton />
        </div>
      </section>
    </Page>
  );
}

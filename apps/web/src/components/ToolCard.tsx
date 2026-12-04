import type { ToolInfo } from '@everything/catalog';
import { Link } from '@tanstack/react-router';

import { worksInBrowser } from '../lib/site';
import { Icon } from './Icon';
import { PlatformBadge, WebBadge } from './PlatformBadge';

export function ToolCard({ tool }: { tool: ToolInfo }) {
  return (
    <Link
      to="/tools/$toolId"
      params={{ toolId: tool.id }}
      className="group flex gap-3 rounded-2xl border border-zinc-200 p-4 transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-zinc-800 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/5"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
        <Icon name={tool.icon} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-semibold group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
          {tool.title}
        </span>
        <span className="text-sm text-zinc-600 dark:text-zinc-400">{tool.description}</span>
        <span className="mt-1 flex flex-wrap gap-1.5">
          {worksInBrowser(tool) ? <WebBadge /> : null}
          <PlatformBadge platforms={tool.platforms} />
        </span>
      </span>
    </Link>
  );
}

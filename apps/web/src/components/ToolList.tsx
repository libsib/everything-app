import type { ToolInfo } from '@everything/catalog';
import { Link } from '@tanstack/react-router';

import { platformLabel } from '../lib/site';
import { Icon } from './Icon';

/** One tool as a list row: icon, title, one-line description and platforms in gray. */
export function ToolRow({ tool }: { tool: ToolInfo }) {
  return (
    <li>
      <Link
        to="/tools/$toolId"
        params={{ toolId: tool.id }}
        className="flex items-start gap-3 px-4 py-3 transition-colors outline-none hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent dark:hover:bg-zinc-900"
      >
        <Icon
          name={tool.icon}
          size={18}
          className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-4">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">{tool.title}</span>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">{tool.description}</span>
          </span>
          <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
            {platformLabel(tool.platforms)}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** A bordered list of tool rows. */
export function ToolList({ tools }: { tools: readonly ToolInfo[] }) {
  return (
    <ul className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {tools.map((tool) => (
        <ToolRow key={tool.id} tool={tool} />
      ))}
    </ul>
  );
}

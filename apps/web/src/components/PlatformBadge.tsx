import type { ToolPlatform } from '@everything/catalog';

import { platformLabel } from '../lib/site';
import { Icon } from './Icon';

export function PlatformBadge({ platforms }: { platforms: readonly ToolPlatform[] }) {
  return (
    <span className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
      {platformLabel(platforms)}
    </span>
  );
}

/** Marks a tool the website runs in the browser. */
export function WebBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
      <Icon name="web" size={14} />
      Works in browser
    </span>
  );
}

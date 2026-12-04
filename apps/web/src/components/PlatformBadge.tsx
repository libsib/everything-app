import type { ToolPlatform } from '@everything/catalog';

import { platformLabel } from '../lib/site';

export function PlatformBadge({ platforms }: { platforms: readonly ToolPlatform[] }) {
  return (
    <span className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
      {platformLabel(platforms)}
    </span>
  );
}

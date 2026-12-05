import type { ToolInfo } from '@everything/catalog';
import { Link } from '@tanstack/react-router';

import { categoryBadgeClass } from '../lib/categoryTone';
import { worksInBrowser } from '../lib/site';
import { Icon } from './Icon';

type TileProps = {
  tool: ToolInfo;
  pinned?: boolean;
  onTogglePin?: (id: string) => void;
  onOpen?: (id: string) => void;
};

/** Square flush tile: icon + centered title at rest; title slides left & description fades in on hover. */
export function ToolTile({ tool, pinned = false, onTogglePin, onOpen }: TileProps) {
  const inBrowser = worksInBrowser(tool);
  return (
    <li className="group relative aspect-square border-r border-b border-zinc-200 bg-white transition-colors duration-200 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-900/90">
      {onTogglePin ? (
        <button
          type="button"
          onClick={() => onTogglePin(tool.id)}
          aria-label={pinned ? `Unpin ${tool.title}` : `Pin ${tool.title}`}
          aria-pressed={pinned}
          title={pinned ? 'Unpin tool' : 'Pin tool'}
          className={`absolute top-3 right-3 z-10 flex size-7 items-center justify-center rounded-md transition-opacity duration-150 outline-none focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent ${
            pinned
              ? 'bg-amber-500/10 text-amber-600 opacity-100 dark:bg-amber-400/15 dark:text-amber-400'
              : 'text-zinc-400 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-zinc-200/70 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 [@media(hover:none)]:opacity-100'
          }`}
        >
          <Icon name={pinned ? 'star' : 'star-outline'} size={15} />
        </button>
      ) : null}

      <Link
        to="/tools/$toolId"
        params={{ toolId: tool.id }}
        onClick={() => onOpen?.(tool.id)}
        className="flex h-full w-full flex-col justify-between p-4 outline-none focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:p-5"
      >
        <div className="flex items-start justify-between gap-2">
          <span
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105 ${categoryBadgeClass(tool.category)}`}
          >
            <Icon name={tool.icon} size={19} />
          </span>
        </div>

        <div className="my-auto w-full py-1">
          <span className="relative left-1/2 block w-max max-w-full -translate-x-1/2 text-center text-[15px] leading-snug font-semibold text-zinc-900 transition-all duration-200 ease-out group-focus-within:left-0 group-focus-within:translate-x-0 group-focus-within:text-left group-hover:left-0 group-hover:translate-x-0 group-hover:text-left dark:text-zinc-100 [@media(hover:none)]:left-0 [@media(hover:none)]:translate-x-0 [@media(hover:none)]:text-left">
            {tool.title}
          </span>
          <div className="grid grid-rows-[0fr] opacity-0 transition-all duration-200 ease-out group-focus-within:grid-rows-[1fr] group-focus-within:opacity-100 group-hover:grid-rows-[1fr] group-hover:opacity-100 [@media(hover:none)]:grid-rows-[1fr] [@media(hover:none)]:opacity-100">
            <div className="overflow-hidden">
              <p className="line-clamp-3 pt-1.5 text-left text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                {tool.description}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
          <span className="flex items-center gap-1.5 truncate">
            {inBrowser ? (
              <>
                <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
                <span className="text-zinc-600 dark:text-zinc-400">In browser</span>
              </>
            ) : (
              <span>Android app</span>
            )}
          </span>
          <Icon
            name="arrow-top-right"
            size={14}
            className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-zinc-900 dark:group-hover:text-zinc-100"
          />
        </div>
      </Link>
    </li>
  );
}

/** Flush grid of square tool tiles with zero gaps between boxes. */
export function ToolList({
  tools,
  isPinned,
  onTogglePin,
  onOpen,
}: {
  tools: readonly ToolInfo[];
  isPinned?: (id: string) => boolean;
  onTogglePin?: (id: string) => void;
  onOpen?: (id: string) => void;
}) {
  return (
    <ul className="grid grid-cols-2 gap-0 border-t border-l border-zinc-200 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 dark:border-zinc-800">
      {tools.map((tool) => (
        <ToolTile
          key={tool.id}
          tool={tool}
          pinned={isPinned?.(tool.id)}
          onTogglePin={onTogglePin}
          onOpen={onOpen}
        />
      ))}
    </ul>
  );
}

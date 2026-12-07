import { KIND_ICON, KIND_LABEL } from '../../lib/docs/files';
import type { DocPosition, RecentDoc } from '../../lib/recentDocs';
import { Icon } from '../Icon';
import { Button, focusRing, formatBytes } from '../ui';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function positionLabel(p: DocPosition | undefined): string | null {
  if (!p) return null;
  if (p.page !== undefined) return `Page ${p.page + 1}`;
  if (p.section !== undefined) return `Part ${p.section + 1}`;
  if (p.sheet !== undefined) return `Sheet ${p.sheet + 1}`;
  return null;
}

type Props = {
  entries: readonly RecentDoc[];
  onOpen: (entry: RecentDoc) => void;
  onClear: () => void;
};

/** Recently opened files (stored in this browser only), newest first, plus "Clear recent". */
export function RecentFiles({ entries, onOpen, onClear }: Props) {
  if (!entries.length) return null;
  return (
    <section aria-labelledby="recent-docs" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="recent-docs" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Recent
        </h2>
        <Button variant="ghost" size="sm" icon="delete-sweep-outline" onClick={onClear}>
          Clear recent
        </Button>
      </div>
      <ul className="flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {entries.map((e) => {
          const where = positionLabel(e.position);
          return (
            <li key={e.key}>
              <button
                type="button"
                onClick={() => onOpen(e)}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900 ${focusRing}`}
              >
                <Icon name={KIND_ICON[e.kind]} size={22} className="shrink-0 text-zinc-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium" title={e.name}>
                    {e.name}
                  </span>
                  <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                    {KIND_LABEL[e.kind]} · {formatBytes(e.size)} · {dateFormat.format(e.openedAt)}
                    {where ? ` · ${where}` : ''}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Kept in this browser only (up to 10 files), so they reopen where you left off.
      </p>
    </section>
  );
}

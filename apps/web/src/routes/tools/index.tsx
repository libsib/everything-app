import { categories, getTool, tools, type ToolCategory, type ToolInfo } from '@everything/catalog';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMemo } from 'react';

import { CategoryChips, filterChip, filterOff, filterOn } from '../../components/CategoryChips';
import { Icon } from '../../components/Icon';
import { Page, PageHeader } from '../../components/Page';
import { SearchBox } from '../../components/SearchBox';
import { ToolList } from '../../components/ToolList';
import { categoryBadgeClass } from '../../lib/categoryTone';
import { useWebPrefs } from '../../lib/prefs';
import { filterTools, isCategory } from '../../lib/search';

type ToolsSearch = {
  q?: string;
  category?: ToolCategory;
  /** Only tools that run in the browser. */
  web?: boolean;
};

const isTrue = (v: unknown) => v === true || v === 'true' || v === 1 || v === '1';

export const Route = createFileRoute('/tools/')({
  validateSearch: (search: Record<string, unknown>): ToolsSearch => ({
    q: typeof search.q === 'string' && search.q.trim() ? search.q : undefined,
    category: isCategory(search.category) ? search.category : undefined,
    web: isTrue(search.web) ? true : undefined,
  }),
  component: ToolsPage,
});

function ToolsPage() {
  const { q = '', category, web = false } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { prefs, isPinned, togglePin, recordRecent, clearRecents } = useWebPrefs();
  const results = filterTools(q, category, web);
  const label = categories.find((c) => c.id === category)?.label;

  const pinnedTools = useMemo(
    () => prefs.pinnedToolIds.map((id) => getTool(id)).filter((t): t is ToolInfo => Boolean(t)),
    [prefs.pinnedToolIds],
  );
  const recentTools = useMemo(
    () => prefs.recentToolIds.map((id) => getTool(id)).filter((t): t is ToolInfo => Boolean(t)),
    [prefs.recentToolIds],
  );
  const showQuickSections = !q.trim() && !category && !web;

  const setQuery = (value: string) =>
    navigate({ search: (prev) => ({ ...prev, q: value || undefined }), replace: true });
  const setCategory = (id: ToolCategory | undefined) =>
    navigate({ search: (prev) => ({ ...prev, category: id }), replace: true });
  const toggleWeb = () =>
    navigate({ search: (prev) => ({ ...prev, web: web ? undefined : true }), replace: true });

  return (
    <Page wide>
      <PageHeader
        title="All tools"
        description={`${tools.length} tools that run on your phone. Some also work right here in your browser.`}
      />

      <div className="flex flex-col gap-3">
        <SearchBox value={q} onChange={setQuery} />
        <div className="flex flex-wrap items-center gap-2">
          <CategoryChips selected={category} onSelect={setCategory} />
          <span
            aria-hidden="true"
            className="mx-1 hidden h-5 w-px bg-zinc-200 sm:block dark:bg-zinc-800"
          />
          <button
            type="button"
            aria-pressed={web}
            onClick={toggleWeb}
            className={`${filterChip} ${web ? filterOn : filterOff}`}
          >
            <Icon name={web ? 'check' : 'web'} size={16} />
            Works in browser
          </button>
        </div>
      </div>

      {showQuickSections && recentTools.length > 0 ? (
        <section className="mt-7" aria-labelledby="recent-tools">
          <div className="mb-2.5 flex items-center justify-between">
            <h2
              id="recent-tools"
              className="text-xs font-semibold tracking-wider text-zinc-500 uppercase dark:text-zinc-400"
            >
              Recently used
            </h2>
            <button
              type="button"
              onClick={clearRecents}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentTools.map((tool) => (
              <Link
                key={tool.id}
                to="/tools/$toolId"
                params={{ toolId: tool.id }}
                onClick={() => recordRecent(tool.id)}
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <span
                  className={`flex size-5 items-center justify-center rounded ${categoryBadgeClass(tool.category)}`}
                >
                  <Icon name={tool.icon} size={13} />
                </span>
                <span>{tool.title}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {showQuickSections && pinnedTools.length > 0 ? (
        <section className="mt-7" aria-labelledby="pinned-tools">
          <h2
            id="pinned-tools"
            className="mb-3 text-xs font-semibold tracking-wider text-zinc-500 uppercase dark:text-zinc-400"
          >
            Pinned ({pinnedTools.length})
          </h2>
          <ToolList
            tools={pinnedTools}
            isPinned={isPinned}
            onTogglePin={togglePin}
            onOpen={recordRecent}
          />
        </section>
      ) : null}

      <p className="mt-7 mb-3 text-sm text-zinc-500 dark:text-zinc-400" aria-live="polite">
        {results.length} {results.length === 1 ? 'tool' : 'tools'}
        {label ? ` in ${label}` : ''}
        {web ? ' that work in your browser' : ''}
        {q ? ` matching “${q}”` : ''}
      </p>

      {results.length > 0 ? (
        <ToolList
          tools={results}
          isPinned={isPinned}
          onTogglePin={togglePin}
          onOpen={recordRecent}
        />
      ) : (
        <div className="rounded-lg border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          No tools match. Try another word or{' '}
          <button
            type="button"
            className="text-zinc-900 underline underline-offset-2 dark:text-zinc-100"
            onClick={() => navigate({ search: {}, replace: true })}
          >
            clear the filters
          </button>
          .
        </div>
      )}
    </Page>
  );
}

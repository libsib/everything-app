import { categories, tools, type ToolCategory } from '@everything/catalog';
import { createFileRoute } from '@tanstack/react-router';

import { CategoryChips, filterChip, filterOff, filterOn } from '../../components/CategoryChips';
import { Icon } from '../../components/Icon';
import { SearchBox } from '../../components/SearchBox';
import { Page, PageHeader } from '../../components/Page';
import { ToolList } from '../../components/ToolList';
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
  const results = filterTools(q, category, web);
  const label = categories.find((c) => c.id === category)?.label;

  const setQuery = (value: string) =>
    navigate({ search: (prev) => ({ ...prev, q: value || undefined }), replace: true });
  const setCategory = (id: ToolCategory | undefined) =>
    navigate({ search: (prev) => ({ ...prev, category: id }), replace: true });
  const toggleWeb = () =>
    navigate({ search: (prev) => ({ ...prev, web: web ? undefined : true }), replace: true });

  return (
    <Page>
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

      <p className="mt-6 mb-3 text-sm text-zinc-500 dark:text-zinc-400" aria-live="polite">
        {results.length} {results.length === 1 ? 'tool' : 'tools'}
        {label ? ` in ${label}` : ''}
        {web ? ' that work in your browser' : ''}
        {q ? ` matching “${q}”` : ''}
      </p>

      {results.length > 0 ? (
        <ToolList tools={results} />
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

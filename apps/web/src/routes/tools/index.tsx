import { categories, tools, type ToolCategory } from '@everything/catalog';
import { createFileRoute } from '@tanstack/react-router';

import { CategoryChips } from '../../components/CategoryChips';
import { Icon } from '../../components/Icon';
import { SearchBox } from '../../components/SearchBox';
import { ToolCard } from '../../components/ToolCard';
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
    <section className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">All tools</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        {tools.length} tools that run entirely on your phone. Some also work right here in your
        browser.
      </p>

      <div className="mt-8 flex flex-col gap-4">
        <SearchBox value={q} onChange={setQuery} />
        <CategoryChips selected={category} onSelect={setCategory} />
        <div>
          <button
            type="button"
            aria-pressed={web}
            onClick={toggleWeb}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
              web
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-zinc-300 text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500'
            }`}
          >
            <Icon name={web ? 'check' : 'web'} size={18} />
            Works in browser
          </button>
        </div>
      </div>

      <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400" aria-live="polite">
        {results.length} {results.length === 1 ? 'tool' : 'tools'}
        {label ? ` in ${label}` : ''}
        {web ? ' that work in your browser' : ''}
        {q ? ` matching “${q}”` : ''}
      </p>

      {results.length > 0 ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          No tools match. Try another word or{' '}
          <button
            type="button"
            className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            onClick={() => navigate({ search: {}, replace: true })}
          >
            clear the filters
          </button>
          .
        </div>
      )}
    </section>
  );
}

import type { CategoryInfo } from '@everything/catalog';
import { Link } from '@tanstack/react-router';

import { Icon } from './Icon';

export function CategoryCard({ category, count }: { category: CategoryInfo; count: number }) {
  return (
    <Link
      to="/tools"
      search={{ category: category.id }}
      className="flex flex-col gap-3 rounded-2xl border border-zinc-200 p-4 transition hover:border-indigo-300 dark:border-zinc-800 dark:hover:border-indigo-500/50"
    >
      <Icon name={category.icon} size={28} className="text-indigo-600 dark:text-indigo-400" />
      <span>
        <span className="block font-semibold">{category.label}</span>
        <span className="text-sm text-zinc-500 dark:text-zinc-400">
          {count} {count === 1 ? 'tool' : 'tools'}
        </span>
      </span>
    </Link>
  );
}

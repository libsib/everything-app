import type { categories, ToolEntry } from '@everything/catalog';

import { icons } from './icons.gen';

export type IconName = keyof typeof icons;

// Compile-time check: every icon the catalog uses is in the generated map.
// If this fails, run `bun run --cwd apps/web gen:icons`.
type CatalogIcon = ToolEntry['icon'] | (typeof categories)[number]['icon'];
const _catalogIconsResolve: Record<CatalogIcon, string> = icons;
void _catalogIconsResolve;

type Props = {
  /** A MaterialCommunityIcons name, e.g. `file-multiple-outline`. */
  name: string;
  size?: number;
  className?: string;
};

/** Renders an @mdi/js icon by its MaterialCommunityIcons (kebab-case) name. */
export function Icon({ name, size = 24, className }: Props) {
  const path = (icons as Record<string, string>)[name];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      className={className}
      fill="currentColor"
    >
      {path ? <path d={path} /> : null}
    </svg>
  );
}

import { categories, tools, type ToolCategory, type ToolInfo } from '@everything/catalog';

export const CATEGORY_IDS = categories.map((c) => c.id) as readonly ToolCategory[];

export function isCategory(value: unknown): value is ToolCategory {
  return typeof value === 'string' && (CATEGORY_IDS as readonly string[]).includes(value);
}

/** Tools matching every word of `query` (title, description, keywords), optionally in one category. */
export function filterTools(query: string, category?: ToolCategory): readonly ToolInfo[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return tools.filter((tool) => {
    if (category && tool.category !== category) return false;
    if (words.length === 0) return true;
    const haystack = [tool.title, tool.description, ...tool.keywords].join(' ').toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}

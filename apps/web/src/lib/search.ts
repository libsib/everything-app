import { categories, tools, type ToolCategory, type ToolInfo } from '@everything/catalog';

import { worksInBrowser } from './site';

export const CATEGORY_IDS = categories.map((c) => c.id) as readonly ToolCategory[];

export function isCategory(value: unknown): value is ToolCategory {
  return typeof value === 'string' && (CATEGORY_IDS as readonly string[]).includes(value);
}

/** Lower-cased words of a search query. */
export function queryWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** True when every word appears in the tool's title or keywords (the sidebar's quick search). */
export function matchesTitleOrKeywords(tool: ToolInfo, words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const haystack = [tool.title, ...tool.keywords].join(' ').toLowerCase();
  return words.every((w) => haystack.includes(w));
}

/**
 * Tools matching every word of `query` (title, description, keywords), optionally in
 * one category and/or only those that work in the browser.
 */
export function filterTools(
  query: string,
  category?: ToolCategory,
  webOnly = false,
): readonly ToolInfo[] {
  const words = queryWords(query);
  return tools.filter((tool) => {
    if (category && tool.category !== category) return false;
    if (webOnly && !worksInBrowser(tool)) return false;
    if (words.length === 0) return true;
    const haystack = [tool.title, tool.description, ...tool.keywords].join(' ').toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}

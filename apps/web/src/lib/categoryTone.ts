import type { ToolCategory } from '@everything/catalog';

const CATEGORY_BADGE_CLASS: Record<ToolCategory, string> = {
  general: 'bg-blue-500/10 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300',
  docs: 'bg-sky-500/10 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  pdf: 'bg-rose-500/10 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
  video: 'bg-indigo-500/10 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300',
  image: 'bg-teal-500/10 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300',
  audio: 'bg-amber-500/10 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
};

/** Subtle light/dark icon badge styling matching each tool category across mobile & web. */
export function categoryBadgeClass(category: ToolCategory): string {
  return CATEGORY_BADGE_CLASS[category];
}

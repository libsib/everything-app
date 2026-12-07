import type { CategoryInfo, ToolCategory } from './types';

/** Categories in display order, with their labels and icons. */
export const categories = [
  { id: 'general', label: 'Utilities', icon: 'toolbox-outline' },
  { id: 'docs', label: 'Documents', icon: 'book-open-page-variant-outline' },
  { id: 'pdf', label: 'PDF', icon: 'file-document-outline' },
  { id: 'video', label: 'Video', icon: 'video-outline' },
  { id: 'image', label: 'Image', icon: 'image-outline' },
  { id: 'audio', label: 'Audio', icon: 'music-note-outline' },
] as const satisfies readonly CategoryInfo[];

export function getCategory(id: ToolCategory): CategoryInfo {
  return categories.find((c) => c.id === id)!;
}

import type { Href } from 'expo-router';

import type { IconName } from '../ui/Icon';

export type ToolCategory = 'video' | 'audio' | 'pdf' | 'image';

/**
 * Every feature exports one of these. The home screen and registry only
 * know about manifests — never about a feature's internals.
 */
export type ToolManifest = {
  id: string;
  title: string;
  description: string;
  category: ToolCategory;
  /** MaterialCommunityIcons name. */
  icon: IconName;
  /** Optional extra search terms (formats, synonyms, actions). */
  keywords?: readonly string[];
  /** Route that opens the tool. Omit for "coming soon" entries. */
  href?: Href;
};

/** `general` holds cross-media tools (e.g. the compress hub); it is shown as "Utilities". */
export type ToolCategory = 'general' | 'docs' | 'video' | 'audio' | 'pdf' | 'image';

export type ToolPlatform = 'android' | 'ios' | 'web';

/** Platform-independent info about one tool. Apps add their own routing on top. */
export type ToolInfo = {
  /** Kebab-case id; also the route name (`/tools/<id>`) in the app. */
  id: string;
  title: string;
  description: string;
  category: ToolCategory;
  /** MaterialCommunityIcons name (web can map it via `@mdi/js`). */
  icon: string;
  /** Extra search terms (formats, synonyms, actions). */
  keywords: readonly string[];
  /** Where the tool works today. */
  platforms: readonly ToolPlatform[];
};

export type CategoryInfo = {
  id: ToolCategory;
  label: string;
  /** MaterialCommunityIcons name. */
  icon: string;
};

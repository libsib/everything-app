import type { ToolInfo, ToolPlatform } from '@everything/catalog';

export const REPO_URL = 'https://github.com/libsib/everything-app';
export const RELEASES_URL = `${REPO_URL}/releases/latest`;
export const LATEST_RELEASE_API =
  'https://api.github.com/repos/libsib/everything-app/releases/latest';

/** "Android", "Android & iOS", "Android, iOS & Web" for a tool's platforms. */
export function platformLabel(platforms: readonly ToolPlatform[]): string {
  const names: Record<ToolPlatform, string> = { android: 'Android', ios: 'iOS', web: 'Web' };
  const order: ToolPlatform[] = ['android', 'ios', 'web'];
  const labels = order.filter((p) => platforms.includes(p)).map((p) => names[p]);
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} & ${labels[labels.length - 1]}`;
}

/** True when the website runs this tool in the browser (catalog platform `web`). */
export function worksInBrowser(tool: ToolInfo): boolean {
  return tool.platforms.includes('web');
}

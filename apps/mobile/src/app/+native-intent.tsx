/**
 * "Open with Everything" (Android VIEW intents) arrives as a content:// or file:// url. Expo
 * Router would treat it as a route, so it is turned into /open?uri=…, which copies the file
 * and hands it to the right viewer. Every other path (deep links, the share-sheet's
 * everythingapp://expo-sharing) is left alone.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (/^(content|file):\/\//i.test(path)) return `/open?uri=${encodeURIComponent(path)}`;
  } catch {
    // encodeURIComponent throws on malformed text; a throw here would crash the app
  }
  return path;
}

/**
 * `file:///a%20b.mp4` -> `/a b.mp4`. Throws for content:// and other non-local URIs.
 *
 * FFmpeg takes plain file-system paths, so every FFmpeg feature converts its picked URIs
 * first. `refusal` starts the error message, e.g. "Only local video files are supported".
 */
export function toLocalPath(uri: string, refusal: string): string {
  if (uri.startsWith('/')) return uri;
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(uri);
  if (!match || match[1].toLowerCase() !== 'file') {
    throw new Error(`${refusal} (got ${match ? `${match[1]}://` : uri}). Pick the file again.`);
  }
  return decodeURIComponent(uri.replace(/^file:\/\//i, ''));
}

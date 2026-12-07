import { DocError } from '@everything/docs';

/** The reader's own message for a known problem (DRM, not a valid file…), else `fallback`. */
export const docErrorMessage = (e: unknown, fallback: string) =>
  e instanceof DocError && e.message ? e.message : fallback;

export const READ_FAILED = 'Could not read this file. It may be damaged.';

/** The whole file as bytes (workers only; the size is checked on the page first). */
export async function fileBytes(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

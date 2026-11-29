import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export type JpegResult = { uri: string; width: number; height: number };

/**
 * Re-encodes any image (HEIC, PNG, WebP, JPEG…) as JPEG, scaling it down so its
 * longest edge is at most `maxEdge`. Never upscales. `width`/`height` are the source size.
 */
export async function toJpeg(
  uri: string,
  {
    width,
    height,
    maxEdge,
    quality,
  }: { width: number; height: number; maxEdge: number; quality: number },
): Promise<JpegResult> {
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > maxEdge) {
    ctx.resize(
      width >= height ? { width: maxEdge, height: null } : { width: null, height: maxEdge },
    );
  }
  const image = await ctx.renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
  return { uri: result.uri, width: result.width, height: result.height };
}

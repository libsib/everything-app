import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export type ImageOutputFormat = 'jpeg' | 'png' | 'webp';

export type TransformImageResult = {
  uri: string;
  width: number;
  height: number;
  size: number;
  format: ImageOutputFormat;
};

export type JpegResult = { uri: string; width: number; height: number };

const SAVE_FORMAT: Record<ImageOutputFormat, SaveFormat> = {
  jpeg: SaveFormat.JPEG,
  png: SaveFormat.PNG,
  webp: SaveFormat.WEBP,
};

export const IMAGE_MIME: Record<ImageOutputFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/**
 * Scales an image so its longest edge is at most `maxEdge` (never upscales)
 * and encodes it to `format` (`jpeg` / `png` / `webp`).
 */
export async function transformImage(
  uri: string,
  {
    width,
    height,
    maxEdge,
    format,
    quality,
  }: {
    width?: number;
    height?: number;
    maxEdge?: number;
    format: ImageOutputFormat;
    quality: number;
  },
): Promise<TransformImageResult> {
  // Decode first so we always know the real size. Callers' width/height can be missing
  // (files shared into the app arrive as 0×0) or pre-EXIF-rotation; the decoded image is truth.
  let image = await ImageManipulator.manipulate(uri).renderAsync();
  try {
    const w = image.width || width || 0;
    const h = image.height || height || 0;
    if (maxEdge && Math.max(w, h) > maxEdge) {
      const resized = await ImageManipulator.manipulate(image)
        .resize(w >= h ? { width: maxEdge, height: null } : { width: null, height: maxEdge })
        .renderAsync();
      image.release();
      image = resized;
    }
    const result = await image.saveAsync({ format: SAVE_FORMAT[format], compress: quality });
    const size = new File(result.uri).size;
    return { uri: result.uri, width: result.width, height: result.height, size, format };
  } finally {
    image.release();
  }
}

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
  const res = await transformImage(uri, { width, height, maxEdge, format: 'jpeg', quality });
  return { uri: res.uri, width: res.width, height: res.height };
}
